"use client";

import { useEffect } from "react";

import {
  cityleagueResultEventIdOfPath,
  prefetchCityleagueResultHint,
} from "@app/utils/cityleagueResultSkeletonHint";

// 押した場所が個別ページへのリンクなら、その大会の ID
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
 * シティリーグの個別ページへのリンクを押したときに、その大会の骨格の手がかりを取りに行く。
 *
 * 個別ページへのリンクは、結果の一覧・開催月などのリンクの一覧(1ページに最大700件ほど)・
 * プロフィール・個別ページの関連リンクと、あちこちにある。リンクごとに仕込まず、ここの1つで拾う。
 * 先に全部のリンクぶんを取っておくことはしない(キャッシュに無い大会では、1件ごとに deckcard-api への
 * 問い合わせが十数本走る)。
 *
 * 取りに行くのは2回の機会:
 *   - 押し下げ(pointerdown): 押してから離すまでの時間を先に使う。離すまでに届けば、骨格は待たずに出る。
 *     スクロールの始まりでも来るので、見込みの呼び出しとして回数を絞る
 *   - クリック: 確実に移動するので、必ず取りに行く(押し下げで取りに行っていれば、何もしない)。
 *     キーボードの Enter や、押し下げを伴わない操作もここで拾う
 *
 * 骨格のほうは、届くまで出るのを待つ(useCityleagueResultHint。上限は HINT_WAIT_LIMIT_MS)。
 * リスナーは passive で、クリックや遷移そのものには手を出さない。document の capture で聞くので、
 * リンクが遷移を始める(React のクリックの処理)より先に走る。
 */
export default function CityleagueResultHintPrefetcher() {
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      // 主ボタン・指・ペンだけ(中クリックや右クリックでは、この画面の中の遷移にならない)
      if (e.button !== 0) return;

      const id = eventIdOfLink(e.target);
      if (id !== undefined) prefetchCityleagueResultHint(id, { speculative: true });
    };

    const onClick = (e: MouseEvent) => {
      // 別のタブ・ウィンドウで開く操作では、この画面の中の遷移にならない
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const id = eventIdOfLink(e.target);
      if (id !== undefined) prefetchCityleagueResultHint(id);
    };

    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    document.addEventListener("click", onClick, { capture: true, passive: true });

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, []);

  return null;
}
