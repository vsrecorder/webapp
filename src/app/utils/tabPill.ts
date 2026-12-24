/*
 * 選択中のタブの背景(HeroUI の Tabs の cursor)は、ブラウザで位置を測り終えるまで出ない。骨格の
 * タブ(FixedTabBarSkeleton の labels)には背景があるので、そのままだと切り替わる瞬間に一度消えて
 * 見える。測り終える(data-initialized が付く)までは、選択中のタブ自身に同じ背景を付けておく。
 * Tabs の classNames.tab に足して使う(記録一覧・シティリーグ結果一覧)。
 *
 * Tailwind はソース中の文字列からクラスを拾うので、組み立てずにリテラルで書いておく。
 */
export const TAB_PILL_UNTIL_MEASURED = [
  "[:has(>[data-slot=cursor]:not([data-initialized=true]))>&[data-selected=true]]:bg-background",
  "dark:[:has(>[data-slot=cursor]:not([data-initialized=true]))>&[data-selected=true]]:bg-default",
  "[:has(>[data-slot=cursor]:not([data-initialized=true]))>&[data-selected=true]]:shadow-small",
].join(" ");
