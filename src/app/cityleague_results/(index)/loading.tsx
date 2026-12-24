import { cookies } from "next/headers";

import CityleagueBrowseSection from "@app/components/organisms/Cityleague/CityleagueBrowseSection";
import CityleagueListPageSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueListPageSkeleton";
import {
  CITYLEAGUE_SELECTED_TAB_COOKIE,
  DEFAULT_CITYLEAGUE_TAB,
  parseCityleagueTab,
} from "@app/utils/cityleagueListPrefs";

// /cityleague_results の Suspense 境界。
//
// このアプリはルートレイアウト(TemplateLayout)が auth() を呼ぶため全ルートが動的で、
// 動的ルートは loading.tsx が無いと <Link> のプリフェッチ対象から外れる。
// つまりこのファイルが無いと、ナビの「大会結果」をタップしてからサーバの描画が
// 終わるまで画面が前のページのまま固まる（実測で約650ms、何も出ない）。
//
// 置き場所が (index) グループなのは、この骨格を /cityleague_results だけに効かせるため。
// cityleague_results/ 直下に置くと months・seasons・environments・[id] にも継承され、
// 中身と噛み合わないリーグ種別タブの骨格が出てしまう。
//
// 選択中のタブは、実ページと同じく cookie から決める。ハードロードでは fallback は
// ハイドレーションされないので、ここで読まないと常にオープンリーグの骨格になる(記録一覧と同じ)
export default async function Loading() {
  const store = await cookies();

  return (
    <CityleagueListPageSkeleton
      initialTab={
        parseCityleagueTab(store.get(CITYLEAGUE_SELECTED_TAB_COOKIE)?.value) ??
        DEFAULT_CITYLEAGUE_TAB
      }
      browseSection={<CityleagueBrowseSection />}
    />
  );
}
