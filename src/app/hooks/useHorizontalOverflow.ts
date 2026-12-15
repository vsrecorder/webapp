"use client";

import { RefObject, useLayoutEffect, useState } from "react";

/*
 * 要素の中身が、実際に横へはみ出しているか。
 *
 * はみ出しているときだけ横スクロール(overflow-x-auto)にする列で使う(HScrollRow・記録一覧の絞り込みのバー)。
 * HeroUI の Modal は iOS で、overflow の指定(auto/scroll)を持つのに実際にははみ出していない要素から
 * 始まるスワイプを preventDefault で止める(react-aria の usePreventScroll)。その列の上に指を置いた
 * 縦のスワイプがモーダルのスクロールに繋がらないので、はみ出していない間は overflow を visible にしておく。
 *
 * 測る前は true(横スクロールの指定のまま描く)。visible で描いてから切り替えると、はみ出す中身が
 * 一瞬だけ列の外へ出る。描画の前に測るので、どちらの向きでもちらつかない。
 * 中身(チップ・候補の件数)は描画のたびに変わるので、毎回測り直す。同じ値なら再描画は起きない
 */
export function useHorizontalOverflow(ref: RefObject<HTMLElement | null>): boolean {
  const [isOverflowing, setIsOverflowing] = useState(true);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => setIsOverflowing(el.scrollWidth > el.clientWidth);
    update();

    // 画面の回転やモーダルの幅の変化に追従する(ResizeObserver の無い環境では描画のたびにだけ測る)
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(el);
    return () => observer?.disconnect();
  });

  return isOverflowing;
}
