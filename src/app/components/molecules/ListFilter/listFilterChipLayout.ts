/*
 * 一覧の絞り込みのバーのボタン・チップの寸法。実物(ListFilterChipRow)と骨格
 * (DeckListFilterBarSkeleton・RecordListFilterBarSkeleton)で共有する。
 * ここがずれると、骨格から実物へ切り替わった瞬間に一覧が上下に跳ねる。
 *
 * 高さは 28px。すぐ上のタブ・切替(32px)より一段小さくして、絞り込みが目立ちすぎないようにする
 * (運営者の指示、2026-12-25。それまでは 32px・文字 12px)。
 * 高さを変えるときは、デッキの記録一覧モーダル(DisplayRecordsModal)のバーの場所の高さも合わせること。
 */

// ボタンとチップに共通の形
export const LIST_FILTER_CHIP_BASE =
  "flex h-7 shrink-0 items-center rounded-full text-[11px] font-bold";
// 「絞り込み」ボタンの中の並び
export const LIST_FILTER_BUTTON_INNER = "gap-1 px-2.5";
// 「絞り込み」ボタンのアイコン
export const LIST_FILTER_BUTTON_ICON = "text-xs";
