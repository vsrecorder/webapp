import { HEADER_BAR_X } from "@app/utils/headerBar";

/*
 * 記録一覧の絞り込みバーの寸法。実物(RecordListFilterBar)と骨格(RecordListFilterBarSkeleton)で共有する。
 * ここがずれると、骨格から実物へ切り替わった瞬間に一覧が上下に跳ねる。
 *
 * バーはタブ(HEADER_BAR、position:fixed)の直下に position:fixed で貼り付き、スクロールしても見え続ける。
 * sticky にしない理由と、流れの中に空き枠を残して横位置・高さを合わせる方法は PinnedBar・useFixedBarAlignment を参照。
 *
 * 縦位置: タブは top-15(60px)/lg:top-29(116px) から高さ 40px(tab h-8 + tabList p-1)。
 * バーはその下端 top-25(100px)/lg:top-39(156px) に貼り付く。
 * 流れの中ではバーは「ヘッダー(pt-14/lg:pt-28) + タブの空き(pt-12)」= 104px/160px から始まるので、
 * 空き枠を 4px 持ち上げて(-mt-1)、ハイドレーションの前後でも貼り付き位置と流れの位置を一致させる
 * (ハイドレーション後は useFixedBarAlignment が実測で上書きする)。
 * ボタンの上下の余白はそろえる(箱の pt-2 と行の pb-2 で 8px ずつ。ボタンは 108px)。以前は pt-3・pb-1 で
 * 上 12px・下 4px と上が広く、タブから離れて見えていた。ボタンは 28px(listFilterChipLayout)なので、箱の高さは 45px。
 */

/*
 * 記録一覧のタブ(fixed)の位置と背景。タブ本体(templates/Records)と骨格(loading.tsx)で共有する。
 *
 * ヘッダーの下端(top-14/lg:top-28)から始めて pt-1 でタブを 60px/116px に置き、地色を不透明に敷く
 * (大会結果のタブと同じ作り)。HEADER_BAR の top-15 のままだと、ヘッダーとの 4px のすき間とタブの角から
 * 下を流れるカードが透けて見え、下の絞り込みバーを不透明にした分だけ目立っていた。
 * タブの位置(60px/116px)と高さは HEADER_BAR のときと同じなので、絞り込みバーの貼り付き位置は変わらない。
 */
export const RECORDS_TAB_BAR_POSITION = `top-14 lg:top-28 pt-1 ${HEADER_BAR_X} app-dot-bg-plain`;

// 一覧の列(カードと同じ幅)
export const RECORD_LIST_FILTER_BAR_COLUMN = "w-full lg:max-w-4xl lg:mx-auto";
// <main> の p-2 を打ち消して画面の端まで地色を敷く(空き枠もこの中に置き、その幅をバーへ写す)
export const RECORD_LIST_FILTER_BAR_BLEED = "-mx-2";
// 流れの中に残す空き枠の既定の持ち上げ
export const RECORD_LIST_FILTER_BAR_SLOT = "-mt-1";
// バーの箱。position は付けない(fixed 化は useFixedBarAlignment が行う。top・z は fixed になって効く)。
// 地色はページのドット背景と同じ .app-dot-bg-plain(不透明。半透明だと下を流れるカードが透けて揺らぐ)
export const RECORD_LIST_FILTER_BAR_BOX =
  "app-dot-bg-plain top-25 z-40 border-b border-default-200/60 pt-2 lg:top-39";
// ボタンとチップの行。px-2 は箱(画面の端まで)の中で、左端をカードの左端にそろえるため。
// デッキ一覧の絞り込みのボタン(deckListFilterBarLayout)とも同じ位置になる
export const RECORD_LIST_FILTER_BAR_ROW = "flex items-center gap-2 px-2 pb-2";
