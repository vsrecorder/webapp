// アコーディオンの見出しを押したとき、見出しのボタンにフォーカスを付ける。
// 中に入力欄を置く AccordionItem の onPress に渡して使う。
//
// これが無いと、Safari(iPhone を含む)で開いたあと、中の入力欄を最初にタップしても
// 入力できない。HeroUI の Accordion は「項目の一覧」として作られていて、まだどの項目にも
// フォーカスが無い状態で中のどこかにフォーカスが入ると、項目の見出しへフォーカスを移す。
// Chrome は見出しを押した時点でボタンにフォーカスが付くので起きないが、Safari は
// ボタンを押してもフォーカスを付けないため、最初の入力欄へのタップがこれに当たる。
export function focusTriggerOnPress(e: { target: Element }) {
  if (e.target instanceof HTMLElement) e.target.focus({ preventScroll: true });
}
