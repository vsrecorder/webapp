"use client";

import { useEffect } from "react";

import {
  cityleagueResultEventIdOfPath,
  prefetchCityleagueResultHint,
} from "@app/utils/cityleagueResultSkeletonHint";

// 触れた(または Enter を押した)場所が個別ページへのリンクなら、その大会の ID
function eventIdOfLink(target: EventTarget | null): number | undefined {
  const anchor = target instanceof Element ? target.closest("a") : null;
  if (!anchor || anchor.target === "_blank") return undefined;

  // 絶対 URL で書かれたリンクも拾えるよう、解決済みの href から読む
  const url = new URL(anchor.href, window.location.href);
  if (url.origin !== window.location.origin) return undefined;
  // いま開いているページ自身へのリンクでは、骨格は出ない
  if (url.pathname === window.location.pathname) return undefined;

  return cityleagueResultEventIdOfPath(url.pathname);
}

/*
 * シティリーグの個別ページへのリンクに指が触れた時点で、その大会の骨格の手がかりを取りに行く。
 *
 * 個別ページへのリンクは、結果の一覧・開催月などのリンクの一覧(1ページに最大700件ほど)・
 * プロフィール・個別ページの関連リンクと、あちこちにある。リンクごとに仕込まず、ここの1つで拾う。
 * 先に全部のリンクぶんを取っておくことはしない(キャッシュに無い大会では、1件ごとに deckcard-api への
 * 問い合わせが十数本走る)。
 *
 * 押し下げで始めるのは、押してから離すまでの時間を稼ぐため(click は離したあとに来る)。
 * リスナーは passive で、遷移そのものには何もしない。
 */
export default function CityleagueResultHintPrefetcher() {
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      // 主ボタン・指・ペンだけ(中クリックや右クリックでは、この画面の中の遷移にならない)
      if (e.button !== 0) return;

      const id = eventIdOfLink(e.target);
      if (id !== undefined) prefetchCityleagueResultHint(id);
    };

    // キーボードで開くときは押し下げが無いので、Enter で始める
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;

      const id = eventIdOfLink(e.target);
      if (id !== undefined) prefetchCityleagueResultHint(id);
    };

    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    document.addEventListener("keydown", onKeyDown, { capture: true, passive: true });

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
      document.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  }, []);

  return null;
}
