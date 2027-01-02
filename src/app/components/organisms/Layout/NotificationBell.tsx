"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { Badge, Button, DropdownTrigger, DropdownMenu, DropdownItem, DropdownSection } from "@heroui/react";
import {
  LuBell,
  LuAward,
  LuFlame,
  LuCrown,
  LuTrendingUp,
  LuCalendarDays,
  LuMegaphone,
  LuFileChartColumn,
  LuBellRing,
  LuChartColumn,
  LuHeart,
} from "react-icons/lu";

import { Dropdown } from "@app/components/atoms/AppDropdown";
import { NotificationType, NotificationCategory } from "@app/types/notification";
import { UserEnvironmentBadgeType } from "@app/types/environment_badge";
import { onNotificationsRefreshRequested } from "@app/utils/notificationEvents";
import { notificationLinkPath } from "@app/utils/notificationLink";
import { NOTIFICATIONS_LIMIT } from "@app/utils/notificationList";
import { rankInfoForName } from "@app/utils/designationRank";
import { environmentBadgeImageUrl } from "@app/utils/badgeImage";
import { formatJSTDateNumeric } from "@app/utils/date";
import { isSameOriginPath } from "@app/utils/url";
import { useLastPositive } from "@app/hooks/useLastPositive";
import {
  type NotificationOpenSnapshot,
  takeNotificationOpenSnapshot,
  usesUnreadLayout,
} from "@app/utils/notificationLayout";

const POLL_INTERVAL_MS = 60 * 1000;
// 初回取得を待つ上限(アイドルが来なくてもこの時間で取る)と、requestIdleCallback が無い環境での待ち時間
const INITIAL_FETCH_TIMEOUT_MS = 3000;
const INITIAL_FETCH_DELAY_MS = 2000;

const CATEGORY_ICON: Record<
  NotificationCategory,
  React.ComponentType<{ className?: string }>
> = {
  badge: LuAward,
  streak: LuFlame,
  designation: LuCrown,
  rank: LuTrendingUp,
  official_event: LuCalendarDays,
  announcement: LuMegaphone,
  weekly_report: LuFileChartColumn,
  monthly_report: LuFileChartColumn,
  environment_report: LuFileChartColumn,
  yearly_report: LuFileChartColumn,
  reminder: LuBellRing,
  env_news: LuChartColumn,
  like: LuHeart,
};

// 通知本文の「モンスターボール級」のような「」内のランク名を抜き出す
function extractRankName(body: string): string | null {
  return body.match(/「(.+?)」/)?.[1] ?? null;
}

// 通知本文の「『スタン環境』環境で対戦をしました！」のような『』内の対戦環境名を抜き出す
// (environmentBadgeNotificationContent の本文フォーマットに対応)
function extractEnvironmentBadgeTitle(body: string): string | null {
  return body.match(/『(.+?)』環境で対戦をしました/)?.[1] ?? null;
}

// 通知本文の「🏆 竜王」のような「」内の"絵文字 称号名"から絵文字部分だけを抜き出す
function extractDesignationEmoji(body: string): string | null {
  return body.match(/「(\S+)\s/)?.[1] ?? null;
}

// 称号を失った/ランクが下がった通知のタイトル。core-apiserverの notifyDesignationLost /
// notifyRankDown が付けるタイトルと一致させる。
const DEMOTION_TITLES = new Set(["称号を失いました", "ランクが下がりました"]);

// 称号喪失・ランクダウンの通知か。獲得系と一目で区別できるよう、アイコンをグレーで表示する。
function isDemotionNotification(notification: NotificationType): boolean {
  return (
    (notification.category === "designation" || notification.category === "rank") &&
    DEMOTION_TITLES.has(notification.title)
  );
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffMin = Math.round((Date.now() - date.getTime()) / 60000);
  const rtf = new Intl.RelativeTimeFormat("ja", { numeric: "auto" });

  if (diffMin < 60) return rtf.format(-diffMin, "minute");

  const diffHour = Math.round(diffMin / 60);
  if (diffHour < 24) return rtf.format(-diffHour, "hour");

  const diffDay = Math.round(diffHour / 24);
  if (diffDay < 7) return rtf.format(-diffDay, "day");

  // 7日以上前は相対表示ではなく日付そのものを表示する
  return formatJSTDateNumeric(date);
}

type Props = {
  userId: string;
  // サーバ(ヘッダー)が取って渡した通知一覧。取れなかったときは undefined(ベルが自分で取る)。
  // 渡されると、最初の描画(サーバの HTML)から未読の印が出る。以前はマウント後に取るまで
  // 印が無く、ページを読み直すたびに数秒消えていた(utils/headerNotificationsServer)
  initialNotifications?: NotificationType[];
};

export default function NotificationBell({ userId, initialNotifications }: Props) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationType[]>(
    initialNotifications ?? [],
  );
  // マウント時に一覧を受け取っていたか。受け取っていれば最初の取得を省く
  // (ヘッダーはレイアウトにあり、画面を移動しても描き直されないので、途中で変わる値ではない)
  const [seeded] = useState(initialNotifications !== undefined);
  const [environmentBadges, setEnvironmentBadges] = useState<UserEnvironmentBadgeType[]>(
    [],
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications],
  );
  // 未読が 0 件になってバッジがフェードアウトする間、中身が「0」に変わってちらつかないよう、
  // 消えている間は最後の件数を出しておく
  const badgeCount = useLastPositive(unreadCount);
  // メニューを開いた瞬間に未読だった通知の控え(閉じている間は null)。
  // 開いている間に既読になった行の配置を変えないために使う(utils/notificationLayout 参照)
  const [openSnapshot, setOpenSnapshot] = useState<NotificationOpenSnapshot | null>(null);
  // 「すべて既読にする」は、開いた時点で未読があれば開いている間は置いたままにする。
  // 押した瞬間に要素ごと消すと見出しの行が一瞬で変わり、押したボタンからフォーカスが外れて
  // body → メニューへ飛ぶので、置いたままフェードアウトさせて触れなくする
  const showMarkAllButton = unreadCount > 0 || (openSnapshot?.unreadIds.size ?? 0) > 0;

  // 環境バッジ通知(body内の対戦環境名)に対応する画像を引くためのタイトル→environment_idマップ
  // 画像の読み込みに失敗した環境 ID。該当する通知はアイコン表示に切り替える
  const [failedBadgeImageIds, setFailedBadgeImageIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const environmentIdByTitle = useMemo(
    () => new Map(environmentBadges.map((b) => [b.title, b.environment_id])),
    [environmentBadges],
  );

  const fetchEnvironmentBadges = useCallback(async () => {
    try {
      const res = await fetch(`/api/users/${userId}/environment_badges`, {
        cache: "no-store",
      });
      if (!res.ok) return;

      const data: { badges: UserEnvironmentBadgeType[] } = await res.json();
      setEnvironmentBadges(data.badges ?? []);
    } catch {
      // ポーリング中の一時的な失敗は無視し、次回の再取得に任せる
    }
  }, [userId]);


  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch(`/api/notifications?limit=${NOTIFICATIONS_LIMIT}`, {
        cache: "no-store",
      });
      if (!res.ok) return;

      const data: { notifications: NotificationType[] } = await res.json();
      setNotifications(data.notifications ?? []);
    } catch {
      // ポーリング中の一時的な失敗は無視し、次回のポーリングに任せる
    }
  }, []);

  useEffect(() => {
    /*
     * 初回の取得は、ページ自身の描画が落ち着くまで待つ。
     *
     * ヘッダーは全ページ共通なので、マウント直後に取ると、どのページを開いても
     * ハイドレーション直後に通知と環境バッジの 2 本が飛び、そのページ自身の取得
     * (一覧・パネル)と CPU・帯域を取り合う。本番ビルド・CPU 4x の実測では、ホームは
     * ハイドレーション後に 11 本の API が並んで最後のパネルが出るまで 5.9 秒かかっていた。
     * 通知の件数バッジは数秒遅れても差し支えないので、アイドルまで待つ
     * (requestIdleCallback が無い WebKit では時間で待つ)。
     * 記録直後の再取得(onNotificationsRefreshRequested)とポーリングはこれまでどおり。
     */
    let cancelled = false;
    const fetchAll = () => {
      if (cancelled) return;
      // 通知一覧は、サーバが渡していれば取り直さない(同じものをもう1回取るだけになる)。
      // そのあとはポーリングが追う
      if (!seeded) fetchNotifications();
      fetchEnvironmentBadges();
    };
    const idleId =
      typeof requestIdleCallback === "function"
        ? requestIdleCallback(fetchAll, { timeout: INITIAL_FETCH_TIMEOUT_MS })
        : null;
    const timeoutId = idleId == null ? setTimeout(fetchAll, INITIAL_FETCH_DELAY_MS) : null;

    const timer = setInterval(fetchNotifications, POLL_INTERVAL_MS);
    // 記録/対戦/デッキ登録の直後はポーリングを待たずその場で再取得する
    // (対戦環境バッジを新規獲得した直後でも画像アイコンが出せるよう、
    // バッジ一覧も通知と合わせて再取得する)
    const unsubscribe = onNotificationsRefreshRequested(() => {
      fetchNotifications();
      fetchEnvironmentBadges();
    });

    return () => {
      cancelled = true;
      if (idleId != null) cancelIdleCallback(idleId);
      if (timeoutId != null) clearTimeout(timeoutId);
      clearInterval(timer);
      unsubscribe();
    };
  }, [fetchNotifications, fetchEnvironmentBadges, seeded]);

  const markAsRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)),
    );

    fetch(`/api/notifications/${id}/read`, { method: "PATCH" }).catch(() => {});
  };

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));

    fetch("/api/notifications/read_all", { method: "POST" }).catch(() => {});
  };

  const handleSelect = (notification: NotificationType) => {
    if (!notification.is_read) markAsRead(notification.id);

    // リンク先を持つ通知(週次レポート・ストリークの途切れ防止など)はタップでそのページへ移動する。
    // core-apiserver が作る link_url はサイト内パスだけなので、それ以外は無視する。
    // "//example.com" や "/\\example.com" のように別オリジンへ解決される値は、
    // 文字の形ではなく解決後のオリジンで弾く(utils/url の isSameOriginPath 参照)。
    // 称号・バッジの通知が持つ古いリンク先(/users)は、パネルのあるホームへ読み替える
    // (utils/notificationLink)。検査は読み替えたあとの値に対して行う。
    const linkPath = notificationLinkPath(notification);
    if (isSameOriginPath(linkPath, window.location.origin)) {
      router.push(linkPath);
    }
  };

  return (
    <Dropdown
      backdrop="opaque"
      onOpenChange={(open) => {
        setOpenSnapshot(open ? takeNotificationOpenSnapshot(notifications) : null);
      }}
      classNames={{
        // 幅は 320px。画面の幅が足りないとき(幅 320px の端末)は、左右に 12px ずつ空けた幅にする
        content:
          "min-w-[min(20rem,calc(100vw-1.5rem))] max-w-[min(20rem,calc(100vw-1.5rem))] p-1.5 rounded-2xl shadow-xl border border-default-100 dark:border-default-50",
      }}
    >
      <DropdownTrigger>
        <Button
          isIconOnly
          variant="light"
          radius="full"
          aria-label="通知"
          className="text-white/70 hover:text-white"
        >
          <Badge
            content={badgeCount}
            color="danger"
            shape="circle"
            size="sm"
            showOutline={false}
            isInvisible={unreadCount === 0}
          >
            <LuBell className="text-xl" />
          </Badge>
        </Button>
      </DropdownTrigger>

      <DropdownMenu
        aria-label="通知一覧"
        variant="flat"
        disallowEmptySelection={false}
        classNames={{ list: "gap-1.5" }}
      >
        <DropdownSection aria-label="ヘッダー" showDivider={notifications.length > 0}>
          <DropdownItem
            key="notifications-header"
            isReadOnly
            textValue="通知"
            className="cursor-default data-[hover=true]:bg-transparent"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">通知</span>
              {showMarkAllButton && (
                <button
                  type="button"
                  onClick={unreadCount > 0 ? markAllAsRead : undefined}
                  tabIndex={unreadCount > 0 ? undefined : -1}
                  aria-disabled={unreadCount === 0 || undefined}
                  className={`text-tiny text-primary hover:underline transition-opacity duration-200 motion-reduce:transition-none ${
                    unreadCount > 0 ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                >
                  すべて既読にする
                </button>
              )}
            </div>
          </DropdownItem>
        </DropdownSection>

        <DropdownSection
          aria-label="通知リスト"
          // 縦スクロールだけにする。overflow-y だけ auto にすると overflow-x も auto 扱いになり、
          // 中身が 1px でもはみ出すと吹き出しの中で横にスクロールできてしまう
          //
          // 高さは 430px まで。画面が低いとき(横向きのスマホ、iPhone SE の Safari など)は、下端が画面の外へ
          // 出て末尾の通知が見えなくなるので、残りの高さに収める。引いているのは、画面の上端から一覧までと、
          // 一覧の下の枠と隙間の合計(ヘッダーの高さが違うので、lg 以上は 43px 多い)
          classNames={{
            group:
              "max-h-[min(430px,calc(100dvh-150px))] lg:max-h-[min(430px,calc(100dvh-193px))] overflow-y-auto overflow-x-hidden",
          }}
        >
          {notifications.length === 0 ? (
            <DropdownItem
              key="empty"
              isReadOnly
              textValue="通知はありません"
              className="cursor-default data-[hover=true]:bg-transparent"
            >
              <p className="text-center text-tiny text-default-400 py-4">
                通知はありません
              </p>
            </DropdownItem>
          ) : (
            notifications.map((notification, index) => {
              // サーバ側に新しいカテゴリが増えても、対応表の更新が届く前のクライアントで
              // ベルごと落ちないよう、未知のカテゴリは汎用のベルアイコンで表示する
              const Icon = CATEGORY_ICON[notification.category] ?? LuBell;
              const isLast = index === notifications.length - 1;
              // 配置(上下の余白)は開いている間に既読になっても変えない。色だけ今の状態で変える
              const unreadLayout = usesUnreadLayout(notification, openSnapshot);
              const rankImage =
                notification.category === "rank"
                  ? rankInfoForName(extractRankName(notification.body) ?? "")?.image
                  : null;
              const designationEmoji =
                notification.category === "designation"
                  ? extractDesignationEmoji(notification.body)
                  : null;
              const environmentBadgeTitle =
                notification.category === "badge"
                  ? extractEnvironmentBadgeTitle(notification.body)
                  : null;
              const matchedEnvironmentId = environmentBadgeTitle
                ? environmentIdByTitle.get(environmentBadgeTitle)
                : undefined;
              const environmentBadgeId =
                matchedEnvironmentId && !failedBadgeImageIds.has(matchedEnvironmentId)
                  ? matchedEnvironmentId
                  : undefined;
              // 称号喪失・ランクダウンは、獲得系と同じ絵文字/ランク画像を使いつつ
              // グレースケールで表示して区別する
              const demotionClass = isDemotionNotification(notification)
                ? " grayscale opacity-60"
                : "";

              return (
                <DropdownItem
                  key={notification.id}
                  textValue={notification.title}
                  // HeroUI のタイトル枠は flex-1 w-full で min-w-0 が無く、長い本文やタイトルの
                  // 内容幅より縮めない。左のアイコンと間隔のぶん行からはみ出して横スクロールの
                  // 原因になっていたので、行の残り幅に収める(タイトルの truncate もこれで効く)
                  classNames={{ title: "min-w-0" }}
                  startContent={
                    environmentBadgeId ? (
                      // 画像の縦横比は環境ごとに違う(1パックは約1:2の縦長、同時発売の2パックは
                      // ほぼ正方形、スタートデッキ100は3:4)。正方形の枠だと1パックだけ面積が半分に
                      // なって小さく見えるので、縦長の枠(28×40)に object-contain で収める。
                      // 縦長は高さいっぱい(約19×40)、正方形は幅いっぱい(28×28)になり、
                      // 見た目の面積がほぼ揃う。占有幅はランク画像と同じ(負の margin 込みで 22px)にして
                      // 本文の書き出し位置を揃える(以前は 16px の枠から 36px の画像を
                      // はみ出させていたため、本文に重なって読みづらかった)
                      <Image
                        src={environmentBadgeImageUrl(environmentBadgeId)}
                        alt=""
                        width={28}
                        height={40}
                        unoptimized
                        className="w-7 h-10 shrink-0 object-contain -ml-1.5"
                        // 画像が CDN に無い環境(2026-12 時点で sv4a)は、壊れた画像の代わりに
                        // 通常のバッジアイコンを出す
                        onError={() =>
                          setFailedBadgeImageIds((prev) => new Set(prev).add(environmentBadgeId))
                        }
                      />
                    ) : rankImage ? (
                      <Image
                        src={rankImage}
                        alt=""
                        width={26}
                        height={26}
                        unoptimized
                        className={`w-6.5 h-6.5 shrink-0 object-contain -ml-1${demotionClass}`}
                      />
                    ) : designationEmoji ? (
                      <span
                        className={`w-5 h-5 shrink-0 flex items-center justify-center text-base leading-none${demotionClass}`}
                      >
                        {designationEmoji}
                      </span>
                    ) : (
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isDemotionNotification(notification)
                            ? "text-default-300"
                            : "text-default-500"
                        }`}
                      />
                    )
                  }
                  className={[
                    !isLast && "border-b border-default-200 dark:border-default-200",
                    // 「すべて既読にする」でメニューを開いたまま既読に変わるとき、余白(配置)は変えず、
                    // 背景だけをフェードさせる。余白を縮めるとスクロール領域の中身が動き、
                    // iOS 実機では再描画が追いつかずにちらつく(utils/notificationLayout 参照)
                    "transition-[background-color] duration-200 motion-reduce:transition-none",
                    unreadLayout ? "my-1.5" : "my-0",
                    !notification.is_read && "bg-primary-50 dark:bg-primary-950/30",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onPress={() => handleSelect(notification)}
                >
                  <div className="flex flex-col gap-1 py-1">
                    <div className="relative flex items-center">
                      {/*
                       * 未読の点。タイトルの左の余白に浮かせ、タイトルの書き出しを未読・既読とも本文と揃える。
                       * 行の中に置いて幅を取ると、開いたまま既読にしたときに点の幅だけが残り、
                       * タイトルが本文より右へずれて見える。
                       * アイコンは行の上下中央にあるので、タイトルの高さに置く点とは重ならない
                       */}
                      <span
                        aria-hidden
                        className={[
                          "absolute right-full top-1/2 mr-1.5 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-primary-500 transition-opacity duration-200 motion-reduce:transition-none",
                          notification.is_read ? "opacity-0" : "opacity-100",
                        ].join(" ")}
                      />
                      <span className="text-sm font-medium truncate">
                        {notification.title}
                      </span>
                    </div>
                    {/* URL のような区切りの無い文字列も右端で切らずに折り返す */}
                    <span className="text-tiny text-default-400 line-clamp-2 wrap-anywhere">
                      {notification.body}
                    </span>
                    <span className="text-tiny text-default-400">
                      {formatRelativeTime(notification.created_at)}
                    </span>
                  </div>
                </DropdownItem>
              );
            })
          )}
        </DropdownSection>
      </DropdownMenu>
    </Dropdown>
  );
}
