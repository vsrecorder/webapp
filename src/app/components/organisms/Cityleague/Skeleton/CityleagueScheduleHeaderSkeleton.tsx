import { Skeleton } from "@heroui/react";

import { CITYLEAGUE_SCHEDULE_HEADER_CLASS } from "@app/components/organisms/Cityleague/cityleagueListLayout";

/*
 * 一覧の先頭に出るスケジュール情報ヘッダー（開催中／直近の結果）のスケルトン。
 *
 * loading.tsx と CityleagueResults（スケジュール取得前の状態）の両方から使う。
 * 片方だけ直すと遷移の途中で高さが変わって一覧全体が縦へずれるため、必ずここを共有する。
 *
 * 枠(色・余白)は実体と同じクラスを使い、中の3行(16/20/16px)だけ棒にする。
 */
export default function CityleagueScheduleHeaderSkeleton() {
  return (
    <div className={CITYLEAGUE_SCHEDULE_HEADER_CLASS}>
      {/* 「開催中」ラベル(点＋文字で実測幅 47px 前後) */}
      <div className="h-4 flex items-center">
        <Skeleton className="h-3 w-12 rounded-full" />
      </div>

      {/* シーズン名(text-sm の行 = 20px、実測幅 182px) */}
      <div className="h-5 flex items-center">
        <Skeleton className="h-4 w-46 rounded-lg" />
      </div>

      {/* 開催期間(text-xs の行 = 16px、実測幅 146px) */}
      <div className="h-4 flex items-center">
        <Skeleton className="h-3 w-36 rounded-lg" />
      </div>
    </div>
  );
}
