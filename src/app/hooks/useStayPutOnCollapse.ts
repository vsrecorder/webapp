"use client";

import { useCallback, useLayoutEffect, useRef } from "react";

/*
 * 一覧をたたんだとき、押したボタンを画面の同じ位置に残す。
 *
 * 「すべて表示 / 閉じる」のボタンは一覧の下にあるので、たたむと減った行のぶんだけ上へ行き、画面には
 * ずっと下の内容が残る(環境バッジは 33 件で約 850px)。減ったぶんだけページも上へ送り、たたんだ一覧が
 * その場に見えるようにする。描き直したあと、画面に出る前に合わせるので、途中の位置は見えない。
 *
 * anchorRef をボタンに付け、たたむ操作の中(開閉の状態を変える前)で markBeforeCollapse を呼ぶ。
 * ページ(ウィンドウ)で送る画面向け。モーダルの本文など、別の箱で送る場所では使えない。
 */
export function useStayPutOnCollapse<T extends HTMLElement>(isExpanded: boolean) {
  const anchorRef = useRef<T>(null);
  const topBeforeCollapseRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const before = topBeforeCollapseRef.current;
    topBeforeCollapseRef.current = null;
    if (isExpanded || before === null || !anchorRef.current) return;

    const top = anchorRef.current.getBoundingClientRect().top - before;
    if (top !== 0) window.scrollBy({ top, behavior: "instant" });
  }, [isExpanded]);

  const markBeforeCollapse = useCallback(() => {
    topBeforeCollapseRef.current = anchorRef.current?.getBoundingClientRect().top ?? null;
  }, []);

  return { anchorRef, markBeforeCollapse };
}
