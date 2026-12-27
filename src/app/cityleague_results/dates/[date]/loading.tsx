"use client";

import { useParams } from "next/navigation";

import TabLabelsSkeleton from "@app/components/molecules/Skeleton/TabLabelsSkeleton";
import CityleagueMonthLink from "@app/components/organisms/Cityleague/CityleagueMonthLink";
import CityleagueHubHeaderSkeleton, {
  SubtitleBar,
  TitleBar,
} from "@app/components/organisms/Cityleague/Skeleton/CityleagueHubHeaderSkeleton";
import { CityleagueResultSkeleton } from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultSkeleton";
import { useCityleagueDateHint } from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";

import {
  cityleagueDateTitleLines,
  dateParamToMonthKey,
  formatDateParam,
  parseDateParam,
} from "@app/utils/cityleagueDate";
import { CITYLEAGUE_DATE_SKELETON_CARDS } from "@app/utils/cityleagueDateSkeletonHint";
import {
  cityleagueLeagueCountLabel,
  leagueTitleToLeagueType,
} from "@app/utils/cityleagueLeagueCount";
import { isDeckArchetypeDate } from "@app/utils/deckArchetype";

// 開催日ページの Suspense 境界。見出し・リーグのタブ・結果カード(CityleagueDateEventTabs)の枠に合わせる。
// 索引側の loading.tsx は (index) グループに閉じてあるので、ここには継承されない。
//
// loading.tsx は props を受け取らないので、開催日はクライアント側で URL から読む(useParams)。
// 『30th CELEBRATION』環境より前の日の大会にはデッキの種類(スプライト・デッキ名・型)が無いので、
// 骨格でもその行を取らない(取ると骨格だけに出て、実体に差し替わるとカードが縮む)
export default function Loading() {
  const { date } = useParams<{ date: string }>();
  // 日付として読めない URL は 404 になる。それまでの間は、日付の所を棒にしておく
  const dateParam = parseDateParam(date);
  const dateText = dateParam ? formatDateParam(dateParam) : undefined;
  const [dateLine, restLine] = cityleagueDateTitleLines(dateText ?? "");

  // その日の大会数と先頭の会場。リンクを押して来たときは押した画面から、URL から直接開いたときは
  // layout.tsx から届く。どちらも無ければ、件数の分からない形で描く
  const hint = useCityleagueDateHint(date);
  const leagueCounts = hint?.counts;
  // 開いたときに選ばれているのは先頭のタブ
  const firstLeague = leagueCounts?.[0];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8">
      <CityleagueHubHeaderSkeleton
        backHref="/cityleague_results/dates"
        backLabel="開催日から探す"
        eyebrow="DATE"
        titleLines={[dateParam ? dateLine : <TitleBar key="date" className="w-48" />, restLine]}
        // 優勝デッキの内訳の行。デッキの種類が付く日にだけある(実体と同じ判定)
        subtitle={isDeckArchetypeDate(date) ? <SubtitleBar className="w-72" /> : undefined}
        count={leagueCounts?.reduce((total, item) => total + item.count, 0)}
        withShare
      />

      <div className="flex flex-col gap-3">
        {leagueCounts ? (
          <TabLabelsSkeleton labels={leagueCounts.map(cityleagueLeagueCountLabel)} size="sm" />
        ) : (
          // リーグのタブ(HeroUI Tabs size="sm" の列は 36px)。どのリーグが何件かはまだ分からない
          <div className="h-9 w-full rounded-medium bg-default-100 animate-pulse" />
        )}

        <div className="flex flex-col w-full gap-3">
          {Array.from(
            {
              length: Math.min(
                firstLeague?.count ?? CITYLEAGUE_DATE_SKELETON_CARDS,
                CITYLEAGUE_DATE_SKELETON_CARDS,
              ),
            },
            (_, index) => (
              <CityleagueResultSkeleton
                key={index}
                withDeckArchetype={isDeckArchetypeDate(date)}
                leagueType={firstLeague && leagueTitleToLeagueType(firstLeague.leagueTitle)}
                dateText={dateText}
                {...hint?.leads[index]}
              />
            ),
          )}
        </div>
      </div>

      {dateParam && (
        <div inert>
          <CityleagueMonthLink monthKey={dateParamToMonthKey(dateParam)} />
        </div>
      )}
    </div>
  );
}
