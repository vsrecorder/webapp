"use client";

import { Card, Chip } from "@heroui/react";
import { LuCalendar } from "react-icons/lu";

import ChipSkeleton from "@app/components/atoms/ChipSkeleton";
import PulseBar from "@app/components/atoms/PulseBar";
import TextSkeleton from "@app/components/atoms/TextSkeleton";
import DeckSpritesSkeleton from "@app/components/molecules/Skeleton/DeckSpritesSkeleton";
import { DeckDetailTopBar } from "@app/components/organisms/Deck/DeckDetailParts";
import { DeckKizunaPanelSkeleton } from "@app/components/organisms/Deck/DeckKizunaPanel";
import { DeckValueMeterSkeleton } from "@app/components/organisms/Deck/DeckValueMeter";
import { DeckVersionPanelSkeleton } from "@app/components/organisms/Deck/DeckVersionPanel";
import { useDeckSkeletonHint } from "@app/components/organisms/Deck/Skeleton/DeckSkeletonHintProvider";
import DeckUsageStatSkeleton from "@app/components/organisms/Deck/Skeleton/DeckUsageStatSkeleton";

import { formatJSTDateWithWeekday } from "@app/utils/date";

/*
 * デッキ詳細(DeckById)の骨格。/decks/[id] の Suspense 境界(loading.tsx)と、
 * サーバで取れずにクライアントが取り直しているあいだの両方で使う。
 *
 * 実体と同じ順・同じ余白で並べ、切り替わっても位置が動かないようにする。固定の文言と
 * 上部バーは実物を出し、データの入る所だけを棒にする。実体のレイアウトを変えたら
 * ここも追従させること。
 *
 * デッキによって出るものが変わる所(デッキ名の行数・アーカイブ済みのチップ・対戦成績・価値メーター・
 * きずな・デッキコード)は、手がかり(DeckSkeletonHintProvider)に合わせる。手がかりの無い項目は、
 * 記録が10戦以上あり、デッキコードもあるデッキの形にする(違うデッキでは、届いたときに
 * 下がずれる)。対戦分析から下は、画面のずっと下なので置かない。
 */
export default function DeckDetailSkeleton({
  valueMeterEnabled = false,
}: {
  valueMeterEnabled?: boolean;
}) {
  const {
    name,
    createdAt,
    isArchived,
    hasDeckCode,
    versionMemo,
    versionTags,
    previousVersionNo,
    usage,
    kizunaLevel,
    envWinRate,
  } = useDeckSkeletonHint();

  return (
    <div
      className="pb-3 mx-auto flex w-full max-w-2xl flex-col gap-3"
      aria-busy="true"
      data-testid="deck-detail-skeleton"
    >
      <span className="sr-only">デッキを読み込み中</span>
      <DeckDetailTopBar />

      {/* 先頭の1枚：スプライト・デッキ名・登録日と、対戦成績 */}
      <Card className="w-full">
        <div className="flex flex-col gap-3 px-3 py-3">
          <div className="flex items-center gap-3">
            <div className="shrink-0">
              <DeckSpritesSkeleton size={48} />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {/* 名前が分かっていれば見えない形で敷き、折り返しの行数を実体に合わせる */}
              <div aria-hidden className="wrap-anywhere text-large font-bold leading-snug">
                {name ? <TextSkeleton>{name}</TextSkeleton> : <PulseBar className="h-4 w-40" />}
              </div>
              <div aria-hidden className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="flex items-center gap-1 text-tiny">
                  <LuCalendar className="invisible text-xs" />
                  {createdAt ? (
                    <TextSkeleton>{formatJSTDateWithWeekday(createdAt)} 登録</TextSkeleton>
                  ) : (
                    <PulseBar className="h-2.5 w-32" />
                  )}
                </span>
                {isArchived && (
                  <ChipSkeleton>
                    <Chip size="sm" variant="flat" className="h-5 text-[0.625rem] font-bold">
                      アーカイブ済み
                    </Chip>
                  </ChipSkeleton>
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-default-200 pt-3">
            <DeckUsageStatSkeleton stat={usage} />
          </div>
        </div>
      </Card>

      {valueMeterEnabled && <DeckValueMeterSkeleton usage={usage} envWinRate={envWinRate} />}

      {/* きずなの付いていないデッキでは、欄ごと出ない */}
      {kizunaLevel !== null && <DeckKizunaPanelSkeleton level={kizunaLevel} />}

      <DeckVersionPanelSkeleton
        hasDeckCode={hasDeckCode}
        isArchived={isArchived ?? false}
        memo={versionMemo}
        tags={versionTags}
        previousVersionNo={previousVersionNo}
      />
    </div>
  );
}
