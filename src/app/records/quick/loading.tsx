"use client";

import { useSearchParams } from "next/navigation";

import QuickRecordSkeleton from "@app/components/organisms/Record/Skeleton/QuickRecordSkeleton";
import { useQuickRecordSkeletonHint } from "@app/components/organisms/Record/Skeleton/QuickRecordSkeletonHintProvider";
import RecordCreatePageSkeleton from "@app/components/organisms/Record/Skeleton/RecordCreatePageSkeleton";

/*
 * /records/quick の Suspense 境界。サーバレンダリング待ちの間に画面が固まって見えるのを防ぐ。
 *
 * すでに記録のある人は、page が記録作成(/records/create)へ送る。クイック記録の骨格を先に出すと、
 * 別の形の画面が一瞬はさまるので、はじめから行き先の骨格を出す。
 */
export default function Loading() {
  const { hint, savedTab } = useQuickRecordSkeletonHint();
  const searchParams = useSearchParams();

  if (hint.hasRecord) return <RecordCreatePageSkeleton savedTab={savedTab} />;

  return (
    <QuickRecordSkeleton
      hasDeck={hint.hasDeck}
      selectsDeck={!!searchParams.get("deck_id")}
      deckName={searchParams.get("deck_name") ?? undefined}
    />
  );
}
