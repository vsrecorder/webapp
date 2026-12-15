"use client";

import { CSSProperties, useCallback, useEffect, useState } from "react";

/*
 * スクロールできる枠の、まだ先がある側を調べる。枠の端をフェードさせて「続きがある」ことを見せるのに使う。
 *
 *   const [ref, edges] = useScrollEdges<HTMLDivElement>("y");
 *   <div ref={ref} style={scrollEdgeFadeStyle("y", edges)}>…</div>
 *
 * スクロール・枠の大きさの変化・中身の増減(選択肢の読み込みなど)のたびに測り直す。
 * ref はコールバック ref なので、モーダルのように後から現れる要素にも付けられる。
 */
export type ScrollEdges = {
  // 先頭側(上・左)にまだ隠れた中身がある
  start: boolean;
  // 末尾側(下・右)にまだ隠れた中身がある
  end: boolean;
};

const NO_EDGES: ScrollEdges = { start: false, end: false };

// 端数のスクロール位置(拡大表示の小数ピクセル)で、端に着いているのに「先がある」と判定しないための遊び
const EDGE_TOLERANCE_PX = 2;

export function useScrollEdges<T extends HTMLElement>(axis: "x" | "y") {
  const [element, setElement] = useState<T | null>(null);
  const [edges, setEdges] = useState<ScrollEdges>(NO_EDGES);

  const ref = useCallback((node: T | null) => setElement(node), []);

  useEffect(() => {
    if (!element) return;

    const update = () => {
      const position = axis === "x" ? element.scrollLeft : element.scrollTop;
      const max =
        axis === "x"
          ? element.scrollWidth - element.clientWidth
          : element.scrollHeight - element.clientHeight;
      const next = {
        start: position > EDGE_TOLERANCE_PX,
        end: position < max - EDGE_TOLERANCE_PX,
      };
      setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
    };

    update();
    element.addEventListener("scroll", update, { passive: true });

    // 枠そのものと、中身の子要素の大きさの変化を見る(枠の高さが上限で止まっていても、中身が伸びれば先ができる)
    // (ResizeObserver の無い環境=テストの jsdom では、スクロールと子要素の出し入れだけで測る)
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    const observeChildren = () => {
      if (!resizeObserver) return;
      resizeObserver.disconnect();
      resizeObserver.observe(element);
      for (const child of Array.from(element.children)) resizeObserver.observe(child);
    };
    observeChildren();

    // 子要素の出し入れ(節が現れる・チップが増える)では、見る対象を付け直す
    const mutationObserver = new MutationObserver(() => {
      observeChildren();
      update();
    });
    mutationObserver.observe(element, { childList: true });

    return () => {
      element.removeEventListener("scroll", update);
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
    };
  }, [element, axis]);

  // 枠が外れている間(モーダルが閉じているなど)は、前の値を残さず「先なし」にする
  return [ref, element ? edges : NO_EDGES] as const;
}

/*
 * まだ先がある側の端をフェードさせる mask。先が無い側はくっきり見せる。
 * 背景の色を問わない(重ねるグラデーションと違い、枠の中身そのものを薄くする)。
 */
export function scrollEdgeFadeStyle(axis: "x" | "y", edges: ScrollEdges, size = 32): CSSProperties {
  if (!edges.start && !edges.end) return {};

  const direction = axis === "x" ? "to right" : "to bottom";
  const start = edges.start ? `transparent 0, #000 ${size}px` : "#000 0";
  const end = edges.end ? `#000 calc(100% - ${size}px), transparent 100%` : "#000 100%";
  const mask = `linear-gradient(${direction}, ${start}, ${end})`;

  return { maskImage: mask, WebkitMaskImage: mask };
}
