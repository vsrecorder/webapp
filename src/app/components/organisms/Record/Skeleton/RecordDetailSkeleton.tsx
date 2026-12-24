import { Card, CardBody, Skeleton } from "@heroui/react";
import { LuChartNoAxesColumn, LuLayers, LuScrollText, LuTag } from "react-icons/lu";

import PulseBar from "@app/components/atoms/PulseBar";
import { RECORD_ACTIONS_POSITION_CLASS } from "@app/components/molecules/Floating/recordActionsPosition";
import RegulationSegmentedControlSkeleton from "@app/components/molecules/Skeleton/RegulationSegmentedControlSkeleton";
import { DeckCardSkeleton } from "@app/components/organisms/Deck/Skeleton/DeckCardSkeleton";
import { UsedDeckEmptySkeleton } from "@app/components/organisms/Deck/Skeleton/DeckCodeCardSkeleton";
import { NextTryNotesCard } from "@app/components/organisms/Match/NextTryNotes";
import NextGymPromptCardSkeleton from "@app/components/organisms/NextGym/NextGymPromptCardSkeleton";
import { NextStepCardSkeleton } from "@app/components/organisms/NextStep/NextStepCard";
import BoardPanel from "@app/components/organisms/Record/BoardPanel";
import RecordHeroSkeleton from "@app/components/organisms/Record/Hero/RecordHeroSkeleton";
import { RECORD_SETTING_DESCRIPTIONS } from "@app/components/organisms/Record/recordSettings";
import { TagSelectorSkeleton } from "@app/components/organisms/Tag/TagSelector";
import { RecordSkeletonHint } from "@app/utils/recordSkeletonHint";

/*
 * 記録詳細(DisplayRecordById)の骨格。/records/[id] の Suspense 境界(loading.tsx)と、
 * RecordById が記録を取っているあいだの両方で使い、継ぎ目なく見せる。
 *
 * 実体と同じ順・同じ余白で並べる。見出しは実物を出し、データの入る所だけを骨格にする。
 * 実体のレイアウトを変えたらここも追従させること。
 *
 * 記録によって出るものが変わる所は、分かっている手がかり(recordSkeletonHint)に合わせる。
 * 手がかりの無い項目は、次の形を代表にする(公式イベント・使用デッキ登録済み・対戦3件・
 * タグ無し・集計対象)。違う記録では、届いたときに高さが変わって下がずれる。
 * 場面を選んで出るカード(前回の「次に試すこと」「次はどこで対戦する？」「次に向けて」)は、
 * 出ると分かっているときだけ置く。
 */
export default function RecordDetailSkeleton(hint: RecordSkeletonHint) {
  // 未登録の実体は「デッキ情報」の区画ごと出さない
  const { hasDeck = true, hasDeckCode = true, tags, nextTries = [], nextCard } = hint;

  return (
    <>
      <div
        className="px-0.5 pt-6 pb-6 flex flex-col gap-4 lg:max-w-2xl lg:mx-auto"
        aria-busy="true"
        data-testid="record-detail-skeleton"
      >
        <span className="sr-only">記録を読み込み中</span>

        <RecordHeroSkeleton {...hint} matchesEditable />

        <NextTryNotesCard items={nextTries} skeleton />

        {nextCard?.kind === "gym" && <NextGymPromptCardSkeleton placement="record" />}
        {nextCard?.kind === "step" && <NextStepCardSkeleton view={nextCard.view} />}

        {hasDeck && (
          <Card shadow="sm" className="w-full overflow-hidden">
            <CardBody className="p-0">
              <BoardPanel icon={<LuLayers />} label="デッキ情報">
                {hasDeckCode ? (
                  <DeckCardSkeleton compact enableCardList />
                ) : (
                  <UsedDeckEmptySkeleton />
                )}
              </BoardPanel>
            </CardBody>
          </Card>
        )}

        <Card shadow="sm" className="w-full overflow-hidden">
          <CardBody className="p-0">
            <div className="px-4 pt-3.5 pb-2.5">
              <span className="text-xs font-bold tracking-wide text-default-500">
                この記録の設定
              </span>
            </div>

            <BoardPanel
              icon={<LuScrollText />}
              label="レギュレーション"
              value={<PulseBar className="h-2.5 w-16" />}
              help={RECORD_SETTING_DESCRIPTIONS.regulation}
            >
              <RegulationSegmentedControlSkeleton />
            </BoardPanel>

            <BoardPanel
              icon={<LuTag />}
              label="タグ"
              value={<PulseBar className="h-2.5 w-10" />}
              help={RECORD_SETTING_DESCRIPTIONS.tag}
            >
              <TagSelectorSkeleton presetCategory="placement" tags={tags} />
            </BoardPanel>

            <BoardPanel
              icon={<LuChartNoAxesColumn />}
              label="戦績集計"
              value={<PulseBar className="h-2.5 w-16" />}
              help={RECORD_SETTING_DESCRIPTIONS.ignoreStats}
            >
              {/* 「集計に含める / 集計から除外」の2択。1つの高さは text-xs の行(1rem) + py-2(1rem) */}
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-divider bg-default-100 p-1">
                <Skeleton className="h-8 rounded-lg" />
                <Skeleton className="h-8 rounded-lg" />
              </div>
            </BoardPanel>
          </CardBody>
        </Card>
      </div>

      {/* 右下の操作ボタン(シェア / 3点メニュー)。後ろのカードに重なるので、
          透けて見える animate-pulse は使わない */}
      <div aria-hidden className={RECORD_ACTIONS_POSITION_CLASS}>
        {[0, 1].map((i) => (
          <div key={i} className="h-12 w-12 rounded-full bg-default-300 shadow-lg" />
        ))}
      </div>
    </>
  );
}
