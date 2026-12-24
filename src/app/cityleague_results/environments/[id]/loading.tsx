"use client";

import { usePathname } from "next/navigation";

import EnvironmentTitleLine from "@app/components/organisms/Cityleague/EnvironmentTitleLine";
import CityleagueEventListSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueEventListSkeleton";
import {
  SubtitleBar,
  TitleBar,
} from "@app/components/organisms/Cityleague/Skeleton/CityleagueHubHeaderSkeleton";
import { useCityleagueHubHint } from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";

// Suspense 境界。索引から遷移した直後に即座にスケルトンを見せ、
// getCityleagueEventsInTerm（イベント全件＋期間内イベントの突き合わせ）の
// 完了を待つ間の「画面が固まって見える」体感を無くす。
//
// 索引側の loading.tsx は (index) グループに閉じてあるので、ここには継承されない。
// 索引側を直下(例: seasons/loading.tsx)へ戻すと、この骨格より先に索引の骨格が出る。
// 詳細側にこのファイルを置いても打ち消せない(2026-09-08 実測)ので、索引側を動かさないこと。
//
// 環境名・期間・日ごとの大会数は、押した画面か layout.tsx(URL から直接開いたとき)から届く
// (useCityleagueHubHint)。どちらも無ければ棒にする
export default function Loading() {
  const { title, subtitle, count, days } = useCityleagueHubHint(usePathname());

  return (
    <CityleagueEventListSkeleton
      header={{
        backHref: "/cityleague_results/environments",
        backLabel: "環境から探す",
        eyebrow: "ENVIRONMENT",
        titleLines: [
          title ? (
            <EnvironmentTitleLine key="environment" title={title} />
          ) : (
            // 環境名が長い一部(26件中5件)は折り返して2行になるが、多くは1行
            <TitleBar key="environment" className="w-64" />
          ),
          "シティリーグ入賞デッキ一覧",
        ],
        subtitle: subtitle ?? <SubtitleBar />,
        count,
      }}
      days={days}
    />
  );
}
