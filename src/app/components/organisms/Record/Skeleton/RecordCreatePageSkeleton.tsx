"use client";

import { useSearchParams } from "next/navigation";

import FixedTabBarSkeleton from "@app/components/molecules/Skeleton/FixedTabBarSkeleton";
import RecordCreateFormSkeleton from "@app/components/organisms/Record/Skeleton/RecordCreateFormSkeleton";
import { HEADER_BAR_TOP, HEADER_BAR_X } from "@app/utils/headerBar";
import { RecordCreateTab, resolveRecordCreateTab } from "@app/utils/recordCreatePrefs";

/*
 * 記録作成(/records/create)のページの骨格。記録作成の loading.tsx と、記録のある人を
 * 記録作成へ送るクイック記録(/records/quick)の loading.tsx で使う。
 *
 * どのタブの形にするかは、実ページと同じ決め方(resolveRecordCreateTab)で決める。
 * loading.tsx は searchParams を受け取れないので、URL による名指しはここで読む。
 *
 * 実体(TemplateRecordCreate)の外側と同じ入れ物で包む。
 *
 *   <div className="flex flex-col pt-1 w-full">   ← 実ページのラッパー
 *     <Tabs className="fixed ..." />              ← fixed なのでフローには乗らない
 *     <div className="py-3 px-1">                 ← HeroUI が付けるタブパネルの余白
 *
 * ここを省くと、骨格だけフォームが上へ16px(pt-1 + py-3)ずれて固定タブバーに潜り込み、
 * 左右も4px(px-1)広くなる。実体へ切り替わった瞬間にフォーム全体が跳ねて見える。
 */
export default function RecordCreatePageSkeleton({
  savedTab,
}: {
  // 最後に選んだタブ(cookie)。サーバで読んで渡す
  savedTab: RecordCreateTab | null;
}) {
  const searchParams = useSearchParams();
  const tab = resolveRecordCreateTab({
    officialEventId: searchParams.get("official_event_id") ?? undefined,
    eventType: searchParams.get("event_type") ?? undefined,
    savedTab,
  });

  return (
    <div className="flex flex-col pt-1 w-full">
      {/* タブ(公式イベント/Tonamel/自由形式) */}
      <FixedTabBarSkeleton count={3} positionClassName={`${HEADER_BAR_TOP} ${HEADER_BAR_X}`} />

      {/* HeroUI の Tab パネルと同じ余白 */}
      <div className="py-3 px-1">
        <RecordCreateFormSkeleton tab={tab} />
      </div>
    </div>
  );
}
