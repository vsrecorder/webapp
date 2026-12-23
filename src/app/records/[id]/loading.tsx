import RecordDetailSkeleton from "@app/components/organisms/Record/Skeleton/RecordDetailSkeleton";

// /records/[id] の Suspense 境界。実体(RecordById)が記録の取得中に出すものと同じ骨格にして、
// サーバレンダリング→ハイドレーション→取得完了までを継ぎ目なく見せる。
export default function Loading() {
  return <RecordDetailSkeleton />;
}
