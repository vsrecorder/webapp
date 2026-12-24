import { HEADER_BAR_X } from "@app/utils/headerBar";

/*
 * シティリーグ結果一覧(/cityleague_results)の、実体と骨格で共有する見た目。
 * 片方だけ変えると、骨格から実体に切り替わった瞬間に動いたり色が変わったりして見える。
 */

/*
 * リーグ種別タブの固定位置と地色。
 *
 * 上端をヘッダーの下端に合わせ(top-14=56px)、タブ自体は pt-1 で元の 60px に置く。
 * 以前は top-15(60px)から始まっていたため、ヘッダー下端との間に 4px の透明な帯が
 * 残り、そこと tabList の角丸のすき間から本文が透けて流れていた
 * (実測でこの帯のピクセルが 12px スクロールごとに 7.68% 変化)。
 * 背景をページと同じ地色で不透明に敷いて塞ぐ。
 * lg はヘッダーが h-28 でタブの top-28 と一致するため隙間が無く、pt は 0 に戻す。
 * 横位置(サイドバーの右・残り幅いっぱい)は HEADER_BAR_X に一本化してある。
 * 以前の left-0 right-0 は、ログイン時のデスクトップでサイドバー(z-40)の上に
 * タブ(z-50)が被さっていた。
 */
export const CITYLEAGUE_TAB_BAR_POSITION = `top-14 lg:top-28 ${HEADER_BAR_X} pt-1 lg:pt-0 app-dot-bg-plain`;

/*
 * 一覧の先頭のスケジュール情報(開催中／直近の結果・シーズン名・期間)の枠。
 *
 * 「開催中」を 1 行目に独立させ、シーズン名を 2 行目、期間を 3 行目に置く。
 * 行の高さ(16/20/16)と gap-0.5 を決め打ちにして
 * 2(border) + 16(py-2) + 16 + 2 + 20 + 2 + 16 = 74px に固定する(実測で一致)。
 * mt-2 は、すぐ上の固定バー(CityleagueBrowseBar)にくっついて見えないための余白。
 */
export const CITYLEAGUE_SCHEDULE_HEADER_CLASS =
  "mt-2 w-full rounded-2xl bg-violet-500/15 border border-violet-500/30 px-4 py-2 flex flex-col items-center gap-0.5";
