/*
 * 横スクロールの列に付けるクラス。overflow-x-auto をそのまま書かず、これを使う。
 *
 *   <div className={`flex gap-1 ${H_SCROLL_ROW}`}>…</div>
 *
 * overflow-x-auto だけだと、CSS の仕様で overflow-y も auto に計算され、列が縦にもスクロールの箱になる。
 * iOS では、その列の上から始めた縦の指の動きを列が自分で受け取り、中身が上下に跳ねる。モーダルの中では
 * react-aria(usePreventScroll)が iOS でだけ全要素に overscroll-behavior: contain を付け、WebKit は contain の
 * 向きを親へ渡さないので、列の上からはモーダルの本文を縦に送れなくなる(2026-12-13 の精査の B)。
 *
 *   - overflow-y-hidden: 縦はスクロールの箱にしない
 *   - overscroll-x-contain: 横の端まで送ったときに、外(モーダルの外枠・ページ)へ伝えない
 *   - overscroll-y-auto: 列の上から始めた縦の動きを外へ渡す(react-aria の contain を縦だけ auto に戻す)
 *
 * はみ出していないときにスクロールの箱のままだと、iOS のモーダルではその上から始めたスワイプが止まる。
 * はみ出しているときだけ箱にしたい列は HScrollRow(atoms)か useHorizontalOverflow を使う。
 */
export const H_SCROLL_ROW =
  "overflow-x-auto overflow-y-hidden overscroll-x-contain overscroll-y-auto";

/*
 * すでに横スクロールの箱になっている要素(HeroUI の Tabs の列は既定で overflow-x-scroll)に足すぶん。
 * 中身は H_SCROLL_ROW から overflow-x-auto を除いたもの
 */
export const H_SCROLL_ROW_AXIS = "overflow-y-hidden overscroll-x-contain overscroll-y-auto";
