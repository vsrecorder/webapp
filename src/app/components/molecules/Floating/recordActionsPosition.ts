/*
 * 記録詳細の右下のフローティング操作群(シェア / 3点メニュー)の位置。実体と骨格で共有する。
 * 下部ナビ(--mobile-nav-height)の上に 16px の間隔を空ける位置に置く。lg以上は
 * 下部ナビが消えるため、画面下から 80px にする。
 */
export const RECORD_ACTIONS_POSITION_CLASS =
  "fixed z-30 bottom-[calc(var(--mobile-nav-height)+var(--recording-bar-height)+1rem)] lg:bottom-20 right-4 lg:right-3 flex flex-col items-center gap-3";
