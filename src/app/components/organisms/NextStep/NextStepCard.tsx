"use client";

import { useEffect, useRef } from "react";
import { Button, Card, CardBody, useDisclosure } from "@heroui/react";
import { LuArrowUpRight, LuCompass, LuPencilLine, LuScale, LuX } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";

import DeckSprites from "@app/components/molecules/DeckSprites";
import DisplaySimilarDecksModal from "@app/components/organisms/Deck/Modal/DisplaySimilarDecksModal";

import { LabArchetypeType, NextStepDeckType } from "@app/types/next_step";
import { WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";

import {
  ACTIVITY_NEXT_STEP_ACTION,
  ACTIVITY_NEXT_STEP_CARD,
  sendDailyActivity,
} from "@app/utils/dailyActivity";
import { findDeckPosition } from "@app/utils/deckEnv";
import {
  NextStepSummary,
  envRankLabel,
  findLabArchetype,
  usageRateLabel,
} from "@app/utils/nextStep";
import { vslabArchetypePageUrl } from "@app/utils/similarDecks";
import { sortedSprites } from "@app/utils/spriteSlot";

type Props = {
  // 対戦一覧からまとめた材料(負けた相手・書き先の対戦・もう書いてある「次に試すこと」)
  summary: NextStepSummary;
  // 使用デッキ。未登録なら null(②を出さない)
  deck: NextStepDeckType | null;
  // バトラボのデッキ種類(負けた相手の入賞デッキへのリンクに使う)。取れなければ空
  archetypes: LabArchetypeType[];
  // 記録の週の対戦環境(週次デッキ使用率)。取得前・失敗は undefined(順位を添えないだけ)
  envStat: WeeklyDeckUsageStatType | undefined;
  // 「次に試すことを書く」。その対戦の編集を、メモに「次に試すこと：」の行を用意して開く
  onWriteNextTry: (matchId: string) => void;
  onDismiss: () => void;
};

type Action = "opponent_lab" | "compare" | "write_next_try";

const SECTION_LABEL_CLASS = "text-tiny font-bold text-default-500";

/*
 * 勝ち越せなかった記録に出す「次に向けて」(SECOND_WEEK_PLAN.md §6.5 案8)。
 *
 * 負けを「次に何を試すか」へつなげる入口を1枚にまとめる。
 *   ① 負けた相手のデッキ … 環境でどれくらい使われているかと、入賞デッキ(バトラボ)への入口
 *   ② 自分のデッキ       … 似ている入賞デッキとの違い(デッキ詳細と同じシート)
 *   ③ 次に試すこと       … 対戦メモに「次に試すこと：」を書く入口。同じデッキの次の記録で見返せる
 * 出せる段だけを出す(スプライトも名前も無い相手・デッキコードの無いデッキは省く)。
 *
 * 出す・出さないの判定は呼び出し側(RecordNextStepCard)が済ませてあり、ここは
 * 「出すと決まったとき」だけ描画される。見出しにも本文にも「負け越し」とは書かない。
 */
export default function NextStepCard({
  summary,
  deck,
  archetypes,
  envStat,
  onWriteNextTry,
  onDismiss,
}: Props) {
  const {
    isOpen: isOpenForSimilarDecks,
    onOpen: onOpenForSimilarDecks,
    onOpenChange: onOpenChangeForSimilarDecks,
    onClose: onCloseForSimilarDecks,
  } = useDisclosure();

  const opponents = summary.opponents.map((opponent) => {
    const ids = sortedSprites(opponent.sprites)
      .slice(0, 2)
      .map((sprite) => sprite.id);
    const position = envStat && ids.length > 0 ? findDeckPosition(envStat, ids) : null;
    const rankLabel = envRankLabel(position?.rank);
    const lab = findLabArchetype(archetypes, opponent);

    return {
      ...opponent,
      // 順位と使用率は別々に持つ(幅が足りないとき、その境目で折り返す)
      env:
        rankLabel && position
          ? { rank: rankLabel, usage: `(使用率 ${usageRateLabel(position.row.usage_rate)})` }
          : null,
      labUrl: lab ? vslabArchetypePageUrl(lab.archetype.id, null, lab.variantId) : null,
    };
  });

  const canCompare = !!deck?.code;
  const canWrite = summary.lastLostMatchId !== null;

  const gaParams = {
    opponents: opponents.length,
    lab_linked: opponents.filter((opponent) => opponent.labUrl !== null).length,
    has_deck_code: canCompare,
    has_next_try: summary.nextTry !== null,
  };
  // 表示の計測は1回だけ。gaParams は描画ごとに作り直されるので、初回の値を控えて使う
  const gaParamsRef = useRef(gaParams);

  useEffect(() => {
    sendGAEvent("event", "next_step_card_impression", gaParamsRef.current);
    void sendDailyActivity([ACTIVITY_NEXT_STEP_CARD]);
  }, []);

  function trackAction(action: Action) {
    sendGAEvent("event", "next_step_card_action", { ...gaParams, action });
    void sendDailyActivity([ACTIVITY_NEXT_STEP_ACTION]);
  }

  function handleDismiss() {
    sendGAEvent("event", "next_step_card_dismiss", gaParams);
    onDismiss();
  }

  return (
    <>
      <Card shadow="sm" className="w-full border-2 border-primary/40">
        <CardBody className="flex flex-col gap-3 p-4">
          <div className="flex h-6 items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-primary">
              <LuCompass className="h-3.5 w-3.5" />
              次に向けて
            </span>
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
          </div>

          {opponents.length > 0 && (
            <section className="flex flex-col gap-2" aria-label="負けた相手のデッキ">
              <span className={SECTION_LABEL_CLASS}>負けた相手のデッキ</span>
              <ul className="flex flex-col gap-2">
                {opponents.map((opponent) => (
                  // 幅 320px ではデッキ名の幅が足りないので、リンクを下の段(右寄せ)へ送る
                  <li
                    key={opponent.key}
                    className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1"
                  >
                    {/* 対戦結果の一覧と同じく、付けていない枠は unknown で幅を揃える */}
                    <DeckSprites sprites={opponent.sprites} size={40} />
                    <div className="flex min-w-[6rem] flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-bold">
                        {opponent.name || "相手のデッキ"}
                      </span>
                      {opponent.env && (
                        <span className="text-tiny leading-snug text-default-500">
                          <span className="inline-block whitespace-nowrap">
                            {opponent.env.rank}
                          </span>
                          <span className="inline-block whitespace-nowrap">
                            {opponent.env.usage}
                          </span>
                        </span>
                      )}
                    </div>
                    {opponent.labUrl && (
                      // バトラボ(別サイト)なので別タブで開く。記録の画面は残す
                      <a
                        href={opponent.labUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackAction("opponent_lab")}
                        className="relative flex h-8 shrink-0 items-center gap-0.5 rounded-full bg-primary/20 px-3 text-xs font-bold text-primary-600 after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] active:opacity-70"
                      >
                        入賞デッキ
                        <LuArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {deck && canCompare && (
            <section
              className="flex flex-col gap-2 border-t border-default-100 pt-3"
              aria-label="自分のデッキ"
            >
              <span className={SECTION_LABEL_CLASS}>自分のデッキ</span>
              <div className="flex items-center gap-2.5">
                <DeckSprites sprites={deck.pokemon_sprites} size={40} />
                <span className="min-w-0 flex-1 truncate text-sm font-bold">{deck.name}</span>
              </div>
              {/* 横に並べるとデッキ名が数文字で切れるので、ボタンは下の段で中央に置く */}
              <Button
                size="sm"
                color="primary"
                variant="flat"
                radius="full"
                className="self-center font-bold"
                startContent={<LuScale className="h-3.5 w-3.5" />}
                onPress={() => {
                  trackAction("compare");
                  onOpenForSimilarDecks();
                }}
              >
                入賞デッキと比べる
              </Button>
            </section>
          )}

          <section
            className="flex flex-col gap-2 border-t border-default-100 pt-3"
            aria-label="次に試すこと"
          >
            <span className={SECTION_LABEL_CLASS}>次に試すこと</span>
            {summary.nextTry !== null ? (
              <div className="flex flex-col gap-0.5">
                <span className="whitespace-pre-wrap break-words text-sm leading-snug">
                  {summary.nextTry}
                </span>
                <span className="text-tiny text-default-500">
                  {deck
                    ? "同じデッキで次に記録するときに表示します"
                    : "対戦メモに残しました"}
                </span>
              </div>
            ) : (
              canWrite && (
                <div className="flex flex-col items-center gap-2">
                  <span className="self-start text-xs leading-snug text-default-500">
                    {deck
                      ? "書いておくと、同じデッキで次に記録するときに表示します。"
                      : "対戦メモに書いておくと、あとから見返せます。"}
                  </span>
                  <Button
                    size="sm"
                    color="primary"
                    radius="full"
                    className="font-bold"
                    startContent={<LuPencilLine className="h-4 w-4" />}
                    onPress={() => {
                      if (summary.lastLostMatchId === null) return;
                      trackAction("write_next_try");
                      onWriteNextTry(summary.lastLostMatchId);
                    }}
                  >
                    次に試すことを書く
                  </Button>
                </div>
              )
            )}
          </section>
        </CardBody>
      </Card>

      {canCompare && (
        <DisplaySimilarDecksModal
          code={deck?.code ?? null}
          isOpen={isOpenForSimilarDecks}
          onOpenChange={onOpenChangeForSimilarDecks}
          onClose={onCloseForSimilarDecks}
        />
      )}
    </>
  );
}
