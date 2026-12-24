"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, CardBody, addToast } from "@heroui/react";
import { LuCheck, LuChevronRight, LuMapPin, LuPlus, LuSearch, LuX } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";

import MyGymEditModal from "@app/components/organisms/MyGym/MyGymEditModal";
import {
  NextGymPromptPlacement,
  nextGymPromptCardProps,
} from "@app/components/organisms/NextGym/nextGymPromptCardProps";
import { cleanOfficialEventTitle } from "@app/components/organisms/Record/officialEventHelpers";

import { OfficialEventType } from "@app/types/official_event";
import { UserGymGetResponseType, UserGymType } from "@app/types/user_gym";

import { writeClientCookie } from "@app/utils/clientCookie";
import {
  ACTIVITY_NEXT_GYM_PROMPT,
  ACTIVITY_NEXT_GYM_REGISTER,
  sendDailyActivity,
} from "@app/utils/dailyActivity";
import { NEXT_GYM_PROMPT_BLOCK_IDS } from "@app/utils/dashboardLayout";
import { dropBlocksFromStoredLayout } from "@app/utils/dashboardLayoutClient";
import { formatJSTTime } from "@app/utils/date";
import { errorMessageOf } from "@app/utils/httpError";
import { forgetRecordNextGymCards } from "@app/utils/recordSkeletonHint";
import { refreshMyGymsOnHome } from "@app/utils/myGymClient";
import { refreshPrefetchedPages } from "@app/utils/routerCacheClient";
import {
  NEXT_GYM_PROMPT_DISMISSED_COOKIE,
  NEXT_GYM_PROMPT_DISMISSED_COOKIE_MAX_AGE,
  formatNextEventDate,
} from "@app/utils/nextGym";

// Myジムの上限の既定値。上流が返す値を正とし、一覧を取り直すまでの繋ぎにだけ使う
const DEFAULT_MY_GYM_LIMIT = 5;

type Props = {
  // どこに出しているか(計測と、登録後の動きの出し分けに使う)
  placement: NextGymPromptPlacement;
  // どの記録を受けた案内か。× で閉じたらこのIDを覚え、次の記録まで出さない
  recordId: string;
  // 記録のイベントから分かったお店。分からなければ null(「よく行くお店はどこ？」の形になる)
  shop: { id: number; name: string } | null;
  // そのお店の次の予定。無ければ null
  nextEvent: OfficialEventType | null;
};

// 「次のジムバトル 12/26(土) 14:00〜」
function nextEventLabel(event: OfficialEventType): string {
  const time = formatJSTTime(event.started_at);

  return `次の${cleanOfficialEventTitle(event.title)} ${formatNextEventDate(event.date)}${
    time ? ` ${time}〜` : ""
  }`;
}

/*
 * 案A「次はどこで対戦する？」(SECOND_WEEK_PLAN.md)。
 *
 * Myジムを1週目に登録した人は、翌週も記録する割合が高い(62% 対 21%)。記録をひと区切り
 * したところで「次に行くお店」を聞き、その場で Myジムに登録してもらう。
 *
 * 出す・出さないの判定は呼び出し側が済ませてあり、ここは「出すと決まったとき」だけ描画される:
 *   記録の詳細画面 … components/organisms/NextGym/RecordNextGymPrompt
 *   ホーム         … templates/Dashboard(プロフィールの直下。記録中カードの場所)
 *
 * 入力のじゃまをしないようモーダルにはしない。行の数は中身によらず同じにしてあり
 * (お店の名前・予定は1行で切る)、骨格(NextGymPromptCardSkeleton)も1種類で済む。
 */
export default function NextGymPromptCard({ placement, recordId, shop, nextEvent }: Props) {
  const router = useRouter();

  const [dismissed, setDismissed] = useState(false);
  // 登録できたお店。登録したら「登録しました」に変えて終わる
  const [registeredShop, setRegisteredShop] = useState<{ id: number; name: string } | null>(
    null,
  );
  const [pending, setPending] = useState(false);

  // お店を探す(Myジムの編集モーダルをそのまま使う)
  const [searchOpen, setSearchOpen] = useState(false);
  const [userGyms, setUserGyms] = useState<UserGymType[]>([]);
  const [limit, setLimit] = useState(DEFAULT_MY_GYM_LIMIT);

  const gaParams = {
    placement,
    shop_known: shop !== null,
    has_next_event: nextEvent !== null,
  };
  // 表示の計測は1回だけ。gaParams は描画ごとに作り直されるので、初回の値を控えて使う
  const gaParamsRef = useRef(gaParams);

  useEffect(() => {
    sendGAEvent("event", "next_gym_prompt_impression", gaParamsRef.current);
    void sendDailyActivity([ACTIVITY_NEXT_GYM_PROMPT]);
  }, []);

  /*
   * ホームで閉じた・登録したら、次にホームを開いたときの骨格からも外し、
   * サーバが組み立てる構成(pinnedIds)を取り直す(おかえりカードと同じ手順)。
   * 登録したときは取り直した結果、同じ場所に「次の対戦」カードが出る。
   */
  useEffect(() => {
    if (placement !== "home") return;
    if (!dismissed) return;

    dropBlocksFromStoredLayout(NEXT_GYM_PROMPT_BLOCK_IDS);
    router.refresh();
  }, [placement, dismissed, router]);

  if (dismissed) return null;

  function markRegistered(registered: { id: number; name: string }, via: "button" | "search") {
    sendGAEvent("event", "next_gym_prompt_registered", { ...gaParams, via });
    void sendDailyActivity([ACTIVITY_NEXT_GYM_REGISTER]);
    setRegisteredShop(registered);
    // 次に記録を開くときの骨格に、もう出ない案内を置かない
    forgetRecordNextGymCards();

    if (placement === "home") {
      // ホームでは「次の対戦」カードへ差し替える。少し間を置いて「登録しました」を見せてから
      dropBlocksFromStoredLayout(NEXT_GYM_PROMPT_BLOCK_IDS);
      setTimeout(() => {
        // 下にあるMyジムのパネルにも反映させる(パネルの取得結果が残っていると、描き直しても古いまま)
        refreshMyGymsOnHome();
        router.refresh();
      }, 1500);
    } else {
      // 「ホームで予定を見る」で開くホームに、登録したお店の予定を出す
      refreshMyGymsOnHome();
    }
  }

  function handleDismiss() {
    sendGAEvent("event", "next_gym_prompt_dismiss", gaParams);
    writeClientCookie(
      NEXT_GYM_PROMPT_DISMISSED_COOKIE,
      recordId,
      NEXT_GYM_PROMPT_DISMISSED_COOKIE_MAX_AGE,
    );
    setDismissed(true);
    // 記録の詳細で閉じたときは、先読みしたホームにも同じ案内が残っているので捨てる
    // (ホームで閉じたときは、上の effect が描き直す)
    if (placement !== "home") refreshPrefetchedPages();
  }

  async function handleRegister() {
    if (!shop || pending) return;

    sendGAEvent("event", "next_gym_prompt_register_click", gaParams);
    setPending(true);

    try {
      const res = await fetch("/api/users/my_gyms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shop_id: shop.id }),
      });

      if (!res.ok) {
        // 上流は「登録済み」と「上限」の両方を409で返す。登録済みは目的を果たしているので成功扱い
        // (別の端末やタブで先に登録した場合など)
        if (res.status === 409) {
          const body = await res.json().catch(() => null);
          const message = typeof body?.message === "string" ? body.message : "";

          if (message.includes("already exists")) {
            markRegistered(shop, "button");
            return;
          }

          throw new Error("Myジムの登録数が上限に達しています。ホームのMyジムから整理してください。");
        }

        throw new Error(`登録に失敗しました: ${res.status}`);
      }

      markRegistered(shop, "button");
    } catch (error) {
      addToast({
        title: "登録に失敗しました",
        description: errorMessageOf(error, "不明なエラー"),
        color: "danger",
        timeout: 8000,
      });
    } finally {
      setPending(false);
    }
  }

  // 検索のモーダルで登録・解除されたら一覧を取り直し、1店舗でも登録されていれば完了にする
  async function handleSearchChanged() {
    try {
      const res = await fetch("/api/users/my_gyms", { cache: "no-store" });
      if (!res.ok) return;

      const data: UserGymGetResponseType = await res.json();
      const gyms = data.user_gyms ?? [];

      setUserGyms(gyms);
      setLimit(data.limit || DEFAULT_MY_GYM_LIMIT);

      if (gyms.length > 0 && registeredShop === null) {
        const last = gyms[gyms.length - 1].shop;
        markRegistered({ id: last.id, name: last.name }, "search");
        setSearchOpen(false);
      }
    } catch {
      // 取り直しに失敗しても登録そのものは済んでいる。次に開いたときに反映される
    }
  }

  function handleSearch() {
    sendGAEvent("event", "next_gym_prompt_search_click", gaParams);
    setSearchOpen(true);
  }

  const registered = registeredShop !== null;

  // 登録した店が案内した店なら、その店の予定をそのまま見せる
  const shownEvent =
    registered && registeredShop.id !== shop?.id ? null : nextEvent;

  const title = registered ? registeredShop.name : (shop?.name ?? "よく行くお店はどこ？");

  const description = shownEvent
    ? nextEventLabel(shownEvent)
    : registered
      ? "予定はホームのMyジムに表示します"
      : shop
        ? "次の予定が出たら、ホームに表示します"
        : "Myジムに登録すると、お店の予定をホームに出します";

  return (
    <>
      <Card {...nextGymPromptCardProps(placement)}>
        <CardBody className="flex flex-col gap-2 p-4">
          <div className="flex h-6 items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-primary">
              {registered ? (
                <>
                  <LuCheck className="h-3.5 w-3.5" />
                  Myジムに登録しました
                </>
              ) : (
                <>
                  <LuMapPin className="h-3.5 w-3.5" />
                  {shop ? "次もこのお店で対戦する？" : "次はどこで対戦する？"}
                </>
              )}
            </span>
            {!registered && (
              <Button
                isIconOnly
                size="sm"
                variant="light"
                radius="full"
                aria-label="この案内を閉じる"
                className="-mr-2 shrink-0"
                onPress={handleDismiss}
              >
                <LuX className="text-medium text-default-400" />
              </Button>
            )}
          </div>

          {/* お店の名前と予定は1行で切る。行の数を中身によらず揃え、骨格を1種類で済ませる */}
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-base font-bold">{title}</span>
            <span className="truncate text-xs text-default-500">{description}</span>
          </div>

          <div className="flex h-8 items-center justify-center gap-2">
            {registered ? (
              placement === "record" ? (
                <Button
                  as={Link}
                  href="/"
                  size="sm"
                  color="primary"
                  variant="flat"
                  radius="full"
                  className="font-bold"
                  endContent={<LuChevronRight className="h-4 w-4" />}
                >
                  ホームで予定を見る
                </Button>
              ) : (
                <span className="text-xs text-default-500">次の予定をここに出します</span>
              )
            ) : shop ? (
              <>
                <Button
                  size="sm"
                  color="primary"
                  radius="full"
                  className="font-bold"
                  startContent={pending ? undefined : <LuPlus className="h-4 w-4" />}
                  isLoading={pending}
                  onPress={handleRegister}
                >
                  Myジムに登録する
                </Button>
                <Button
                  size="sm"
                  variant="light"
                  radius="full"
                  className="text-xs font-bold text-default-500"
                  onPress={handleSearch}
                >
                  別のお店を探す
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                color="primary"
                radius="full"
                className="font-bold"
                startContent={<LuSearch className="h-4 w-4" />}
                onPress={handleSearch}
              >
                お店を探す
              </Button>
            )}
          </div>
        </CardBody>
      </Card>

      <MyGymEditModal
        isOpen={searchOpen}
        onOpenChange={setSearchOpen}
        userGyms={userGyms}
        limit={limit}
        onChanged={() => void handleSearchChanged()}
      />
    </>
  );
}
