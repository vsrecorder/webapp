import { cookies } from "next/headers";

import RecordListPageSkeleton from "@app/components/organisms/Record/Skeleton/RecordListPageSkeleton";
import {
  RECORDS_SELECTED_TAB_COOKIE,
  RECORD_LIST_SHAPE_COOKIE,
  parseRecordsTab,
} from "@app/utils/recordListPrefs";

/*
 * /records の Suspense 境界。実ページ(TemplateRecords)と同じ「上部固定タブ＋絞り込みバー＋記録カード一覧」の
 * 枠を即座に見せ、サーバレンダリング待ちの間に画面が固まって見えるのを防ぐ。
 *
 * 置き場所が (index) グループなのは、この骨格を /records だけに効かせるため
 * (/cityleague_results と同じ理由)。records/ 直下に置くと create・quick・[id] にも継承され、
 * それぞれが自前の loading.tsx を持っていても、子セグメントのツリーが組み上がるまでは
 * 外側にあるこの境界が使われて、記録一覧のカード骨格が先に出てしまう。
 *
 * 選択中のタブと一覧の形は、実ページと同じく cookie から決める。ハードロードでは fallback は
 * ハイドレーションされないので、ここで読まないと常に既定の形になる(デッキ一覧と同じ)
 */
export default async function Loading() {
  const store = await cookies();

  return (
    <RecordListPageSkeleton
      initialTab={parseRecordsTab(store.get(RECORDS_SELECTED_TAB_COOKIE)?.value) ?? "all"}
      initialShape={store.get(RECORD_LIST_SHAPE_COOKIE)?.value}
    />
  );
}
