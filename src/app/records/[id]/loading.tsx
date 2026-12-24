"use client";

import { useParams } from "next/navigation";

import RecordDetailSkeleton from "@app/components/organisms/Record/Skeleton/RecordDetailSkeleton";
import { useAwaitedRecordSkeletonHint } from "@app/components/organisms/Record/Skeleton/RecordSkeletonHintProvider";

/*
 * /records/[id] の Suspense 境界。実体(RecordById)が記録の取得中に出すものと同じ骨格にして、
 * サーバレンダリング→ハイドレーション→取得完了までを継ぎ目なく見せる。
 *
 * 使用デッキの有無と対戦の件数は、手前の画面で分かっていれば(URL から直接開いたときは
 * layout.tsx がサーバで取れれば)骨格に反映する。
 * loading.tsx は props を受け取らないので、ID はクライアント側で URL から読む(useParams)。
 */
export default function Loading() {
  const { id } = useParams<{ id: string }>();

  return <RecordDetailSkeleton {...useAwaitedRecordSkeletonHint(id)} />;
}
