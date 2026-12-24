"use client";

import NextStepCard, { NextStepCardSkeleton } from "@app/components/organisms/NextStep/NextStepCard";
import { useRecordSkeletonHint } from "@app/components/organisms/Record/Skeleton/RecordSkeletonHintProvider";

import { useRecordNextStep } from "@app/hooks/useRecordNextStep";

import { MatchType } from "@app/types/match";
import { RecordGetByIdResponseType } from "@app/types/record";

type Props = {
  record: RecordGetByIdResponseType;
  // 対戦一覧。取得前・取得失敗は null(出さない)
  matches: MatchType[] | null;
  // 対戦一覧を取っている最中か(matches が null なのが、取得前か失敗かを分ける)
  loadingMatches?: boolean;
  // 「次に試すことを書く」。その対戦の編集を、メモに「次に試すこと：」の行を用意して開く
  onWriteNextTry: (matchId: string) => void;
};

/*
 * 記録の詳細画面に、勝ち越せなかった記録の「次に向けて」を出す(SECOND_WEEK_PLAN.md §6.5 案8)。
 * 出す・出さないの判定と中身は hooks/useRecordNextStep が持つ。
 *
 * 決まるまでは、骨格(RecordDetailSkeleton)に置いてあったカードをそのまま続ける。
 * 何も描かないと、カードがいったん消えてまた出て、下が2回動く。
 */
export default function RecordNextStepCard({
  record,
  matches,
  loadingMatches = false,
  onWriteNextTry,
}: Props) {
  const { view, settled, dismiss } = useRecordNextStep(record, matches);
  const { nextCard } = useRecordSkeletonHint(record.id);

  const pending = loadingMatches || (matches !== null && !settled);
  if (pending && nextCard?.kind === "step") return <NextStepCardSkeleton view={nextCard.view} />;

  if (!view) return null;

  return (
    <NextStepCard
      // 表示の計測はカードを置いたときに1回。画面を保ったまま別の記録へ移ったら数え直す
      key={record.id}
      view={view}
      onWriteNextTry={onWriteNextTry}
      onDismiss={dismiss}
    />
  );
}
