import { auth } from "@app/auth";

import GuestAuthButtons from "./GuestAuthButtons";
import UserMenu from "./UserMenu";
import Logo from "./Logo";
import NotificationBell from "./NotificationBell";
import CurrentEnvironment from "./CurrentEnvironment";
import ThemeSwitcher from "@app/components/molecules/Theme/ThemeSwitcher";
import ReloadButton from "@app/components/molecules/Header/ReloadButton";
import { UserType } from "@app/types/user";
import { EnvironmentType } from "@app/types/environment";
import { getAppIconUrl, isDevEnv } from "@app/utils/appIcon";
import { getStatusBarColor } from "@app/utils/pwaColors";
import { TOP_CHROME } from "@app/utils/headerBar";
import { todayJSTDateString } from "@app/utils/date";

import { upstreamUrl } from "@app/utils/upstream";
import { fetchCoreApi } from "@app/utils/coreApiFetch";
import { getHeaderNotifications } from "@app/utils/headerNotificationsServer";

async function fetchUser(id: string): Promise<UserType> {
  const res = await fetchCoreApi(upstreamUrl`/api/v1beta/users/${id}`, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });

  // エラー応答の本文(JSON)をユーザ情報として描かないよう、200 以外は失敗として扱う
  if (res.status !== 200) throw new Error(`failed to fetch user: ${res.status}`);

  const ret: UserType = await res.json();
  return ret;
}

async function fetchCurrentEnvironment(): Promise<EnvironmentType | null> {
  const today = todayJSTDateString();

  try {
    const res = await fetchCoreApi(upstreamUrl`/api/v1beta/environments?date=${today}`, {
      cache: "no-store",
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (res.status === 200) return res.json();
    return null;
  } catch {
    return null;
  }
}

// ログイン時の lg 以上は、サイドバー(DesktopNavigation)が非対応バナーの下から画面下端までを占め、
// ロゴもサイドバーの上端に置く。ヘッダーはサイドバーの右、本文の上だけに置く。
// 高さの合計(バナー 32px + 本体 80px = 112px)は従来どおりなので、ヘッダー直下に貼り付く
// 固定バー(utils/headerBar.ts)や main の pt-28 はそのまま使える。
function HeaderShell({
  children,
  hasSidebar = false,
}: {
  children: React.ReactNode;
  hasSidebar?: boolean;
}) {
  // dev環境は本番の青系グラデーションと一目で区別できるようオレンジ系にする
  const gradientClass = isDevEnv()
    ? "bg-linear-to-br from-orange-500/90 via-orange-600/90 to-amber-700/90"
    : "bg-linear-to-br from-blue-600/90 via-indigo-600/90 to-violet-700/90";

  return (
    <>
      {/*
        本サービスはモバイル専用のため、デスクトップ幅（lg以上）でのみ非対応の旨を表示する。
        サイドバーの上も含めた画面全幅の帯にする(サイドバーとヘッダーはこの下に並ぶ)
      */}
      <div
        className={`fixed z-50 ${TOP_CHROME} top-0 left-0 right-0 hidden lg:flex items-center justify-center h-8 bg-amber-400 text-amber-950 text-xs font-semibold`}
      >
        本サービスはモバイル専用です。デスクトップでの動作は保証されません。
      </div>
      <header
        className={`fixed z-50 ${TOP_CHROME} top-0 lg:top-8 left-0 right-0 h-14 lg:h-20 ${hasSidebar ? "lg:left-56" : ""}`}
      >
        {/*
          iOS の standalone PWA では、position:fixed な要素に直接 backdrop-blur を
          かけると、その中の transform アニメーション（マーキー）が再描画されなく
          なることがあるため、ぼかし背景だけを別レイヤー（absolute）に分離し、
          コンテンツ側は backdrop-filter の直接の対象にならないようにする。

          本文との区切りはこのレイヤーの下向きの薄い影で表す。以前は白15%の
          下端境界線だったが、ダークモードでは背後が暗く、明るい線がはっきり
          浮いて見えたため、影に置き換えた。影は箱の外側へ落ちるので、境界線の
          ように1pxぶん背景が抜ける問題も起きない。
        */}
        <div
          className={`absolute inset-0 ${gradientClass} backdrop-blur-md shadow-[0_3px_8px_-2px_rgba(0,0,0,0.18)]`}
        />
        {/*
          ホーム画面アプリでは、真上の通知バーを OS が単色(getStatusBarColor)で塗る。
          斜めのグラデーションのままだと、特に右側(紫)で通知バーとの境目がはっきり見えるので、
          上端をその単色にして下へ向かって透明に抜き、下地のグラデーションへ溶かす。
          ブラウザ表示では通知バーの色を指定していないので出さない(globals.css の
          .header-statusbar-blend。目印の data-standalone は platformDetectScript が付ける)。
        */}
        <div
          aria-hidden
          className="header-statusbar-blend absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `linear-gradient(to bottom, ${getStatusBarColor()}, ${getStatusBarColor()}00)`,
          }}
        />
        {/*
          サイドバーがあるときは中央寄せをやめ、サイドバーの縁から並べる(ロゴが無いぶん、
          中央寄せだと広い画面で対戦環境の表示がサイドバーから離れて浮く)
        */}
        <div
          className={`relative max-w-7xl mx-auto flex items-center justify-between px-4 h-full ${hasSidebar ? "lg:max-w-none lg:px-8" : ""}`}
        >
          {children}
        </div>
      </header>
    </>
  );
}

export default async function Header() {
  const session = await auth();
  const iconUrl = getAppIconUrl();
  const isDev = isDevEnv();

  if (session) {
    // 通知一覧は、ベルの未読の印を最初の描画から出すために一緒に取る
    // (取れなければ undefined で、ベルが自分で取る。utils/headerNotificationsServer)
    const [user, env, notifications] = await Promise.allSettled([
      fetchUser(session.user.id),
      fetchCurrentEnvironment(),
      getHeaderNotifications(session.user.id),
    ]);

    const resolvedUser = user.status === "fulfilled" ? user.value : null;
    const resolvedEnv = env.status === "fulfilled" ? env.value : null;
    const resolvedNotifications =
      notifications.status === "fulfilled" ? notifications.value : undefined;

    return (
      <HeaderShell hasSidebar>
        {/* lg 以上はサイドバーの上端にロゴがあるので、ヘッダーには出さない */}
        <Logo iconUrl={iconUrl} className="lg:hidden" />
        {resolvedEnv && <CurrentEnvironment environment={resolvedEnv} />}

        {/* ml-auto: 対戦環境が取れず、lg でロゴも隠れて子がこれだけになっても右端に置く */}
        <div className="ml-auto flex items-center gap-1 shrink-0">
          <ReloadButton />
          <ThemeSwitcher />
          {resolvedUser && (
            <div className="-ml-1.5">
              <NotificationBell
                userId={resolvedUser.id}
                initialNotifications={resolvedNotifications}
              />
            </div>
          )}
          {/* アバターはアイコンボタンと違い枠内に余白がないため、見た目の間隔を揃えるためのマージン */}
          <div className="ml-2">
            {resolvedUser ? (
              <UserMenu user={resolvedUser} iconUrl={iconUrl} isDevEnv={isDev} />
            ) : (
              /*
                ユーザ情報が取れなかった(上流の失敗・無応答)ときは、アイコンを消さずに
                同じ大きさ(Avatar size="md" = 40px)の骨格を残す。消すと右端の並びが詰まり、
                ホームのプロフィールカードの骨格とも食い違う
              */
              <div
                aria-hidden
                className="w-10 h-10 rounded-full bg-white/25 ring-2 ring-white/40 animate-pulse"
              />
            )}
          </div>
        </div>
      </HeaderShell>
    );
  } else {
    return (
      <HeaderShell>
        <Logo iconUrl={iconUrl} />
        <div className="flex items-center gap-1">
          <ReloadButton />
          <ThemeSwitcher />
          {/* Firebase を引く部品は未ログインのときだけ読む(GuestAuthButtons 参照) */}
          <GuestAuthButtons iconUrl={iconUrl} isDevEnv={isDev} />
        </div>
      </HeaderShell>
    );
  }
}
