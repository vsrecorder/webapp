/*
 * デッキ一覧のヘッダー(固定バー)の中の並び。実物(templates/Decks)と骨格(DeckListPageSkeleton)で共有する。
 * ここがずれると、骨格から実物へ切り替わった瞬間にバーの高さが変わり、一覧が上下に跳ねる。
 *
 * 1段目が状態切替・表示切替(h-10。記録一覧のタブと同じ縦幅)、2段目が絞り込みのボタンとチップ(h-7。listFilterChipLayout)。
 * バー自体の位置と上下の余白は DeckViewToggleBar が持つ。
 */

// 1段目と2段目の積み方
export const DECK_LIST_HEADER_STACK = "flex w-full flex-col gap-2";
// 2段目(絞り込みのボタンとチップの列＋右端の並び順のボタン)。カードの列と同じ幅で、左端をカードにそろえる
export const DECK_LIST_FILTER_BAR_ROW = "flex w-full items-center gap-2";
/*
 * 2段目の左側(絞り込みのボタン・件数・チップ)。残りの幅を使い、収まらなければ横にスクロールする
 * (スクロールの指定は ListFilterChipRow の LIST_FILTER_CHIP_ROW_SCROLL を足す)。
 * -mb-2 pb-2 は、行の高さを変えずに、この箱をバーの下の余白(8px)まで広げるため。スクロールの箱は
 * はみ出した部分を切り取るので、広げておかないとボタンの押せる範囲を下へ広げられない(listFilterChipLayout)。
 */
export const DECK_LIST_FILTER_BAR_CHIPS = "-mb-2 flex min-w-0 flex-1 items-center gap-2 pb-2";
