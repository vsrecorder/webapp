"use client";

import { useParams, usePathname } from "next/navigation";

import CityleagueEventListSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueEventListSkeleton";
import { TitleBar } from "@app/components/organisms/Cityleague/Skeleton/CityleagueHubHeaderSkeleton";
import { useCityleagueHubHint } from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";

import { cityleagueMonthTitleLines, parseMonthKey } from "@app/utils/cityleagueDate";

// Suspense 境界。索引から遷移した直後に即座にスケルトンを見せ、
// getCityleagueEventsInTerm（イベント全件＋期間内イベントの突き合わせ）の
// 完了を待つ間の「画面が固まって見える」体感を無くす。
//
// 索引側の loading.tsx は (index) グループに閉じてあるので、ここには継承されない。
// 索引側を直下(例: seasons/loading.tsx)へ戻すと、この骨格より先に索引の骨格が出る。
// 詳細側にこのファイルを置いても打ち消せない(2026-09-08 実測)ので、索引側を動かさないこと。
//
// loading.tsx は props を受け取らないので、題に出す開催月はクライアント側で URL から読む(useParams)。
// 日ごとの大会数は、押した画面か layout.tsx(URL から直接開いたとき)から届く(useCityleagueHubHint)
export default function Loading() {
  const { month } = useParams<{ month: string }>();
  const { count, days } = useCityleagueHubHint(usePathname());
  const monthKey = parseMonthKey(month);
  const [monthLine, restLine] = cityleagueMonthTitleLines(monthKey ?? "");

  return (
    <CityleagueEventListSkeleton
      header={{
        backHref: "/cityleague_results/months",
        backLabel: "開催月から探す",
        eyebrow: "MONTH",
        titleLines: [monthKey ? monthLine : <TitleBar key="month" className="w-28" />, restLine],
        count,
      }}
      days={days}
    />
  );
}
