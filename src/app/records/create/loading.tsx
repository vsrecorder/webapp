import { cookies } from "next/headers";

import RecordCreatePageSkeleton from "@app/components/organisms/Record/Skeleton/RecordCreatePageSkeleton";
import {
  RECORD_CREATE_SELECTED_TAB_COOKIE,
  parseRecordCreateTab,
} from "@app/utils/recordCreatePrefs";

/*
 * /records/create の Suspense 境界。実ページ(TemplateRecordCreate)と同じ
 * 「上部固定タブ＋入力フォーム」の枠を即座に見せ、サーバレンダリング待ちの間に
 * 画面が固まって見えるのを防ぐ。
 *
 * どのタブの骨格を出すかは実ページと同じく、URL の名指しと cookie から決める(recordCreatePrefs)。
 * ハードロードでは fallback はハイドレーションされないので、cookie をここで読まないと
 * 自由形式・Tonamel を使う人にも公式イベントの形(検索欄とプレビューカード)が出て、
 * 実体に切り替わった瞬間にフォームが組み替わって見える。
 */
export default async function Loading() {
  const store = await cookies();

  return (
    <RecordCreatePageSkeleton
      savedTab={parseRecordCreateTab(store.get(RECORD_CREATE_SELECTED_TAB_COOKIE)?.value)}
    />
  );
}
