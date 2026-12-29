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

/*
 * ボタン(絞り込み・すべて解除・並び順)の押せる範囲を、見た目より下へ 8px 広げる(高さ 28px → 36px)。
 * 見た目は変えない。バーの下の余白(8px)を使うので、ほかの部品には重ならない。
 * 上へは広げない(すぐ上のタブ・切替の押せる範囲に重なる)。
 *
 * チップの列は横スクロールの箱(overflow)で、箱の外へはみ出した部分は切り取られて押せない。
 * 列が下の余白まで含んでいること(記録一覧の行は pb-2、デッキ一覧の列は -mb-2 pb-2)。
 */
export const LIST_FILTER_HIT_BELOW =
  "relative after:absolute after:inset-x-0 after:top-full after:h-2 after:content-['']";

/*
 * チップの ×(見た目は 24px 四方)の押せる範囲。左へ 12px(条件の名前の末尾に少し掛かる)、右へ 6px
 * (チップの右の余白 2px と、隣とのすき間 8px の半分)、上へ 2px(チップの上端まで)広げる。
 * 下は、列が下の余白を含むとき(LIST_FILTER_HIT_BELOW と同じ条件)だけ 10px、そうでなければチップの下端まで。
 * 合わせて 42×36px(下へ広げないときは 42×28px)。名前の大半は押しても外れないままにする
 * (チップに触れただけで条件が消えると、横に送ろうとした指で外してしまう)。
 */
export const LIST_FILTER_CHIP_REMOVE_HIT =
  "relative before:absolute before:-left-3 before:-right-1.5 before:-top-0.5 before:content-['']";
export const LIST_FILTER_CHIP_REMOVE_HIT_BELOW = "before:-bottom-2.5";
export const LIST_FILTER_CHIP_REMOVE_HIT_FLUSH = "before:-bottom-0.5";

/*
 * 「絞り込み」の右の件数。3桁ぶんの幅を最初から取り、数字は右へ寄せる(「件」の位置が動かない)。
 *
 * 条件を変えるとチップが先に変わり、件数は読み込みのあとで変わる。幅を数字に任せると、桁が変わったとき
 * (10件 → 4件)に、出たばかりのチップが遅れて横へ動く。4桁(1,234件)からは幅が伸びる。
 * 3ch は数字3つ(tabular-nums なので同じ幅)、1em は「件」。
 */
export const LIST_FILTER_COUNT =
  "min-w-[calc(3ch+1em)] shrink-0 text-right text-[11px] font-bold tabular-nums text-default-500";
/*
 * 前の条件の件数を出している間(読み込み中)。少し待ってから薄くする(globals.css)。
 * すぐ薄くすると、一瞬で終わる読み込みのたびに件数が薄くなって戻り、ちらついて見える。
 */
export const LIST_FILTER_COUNT_STALE = "list-filter-count-stale";
