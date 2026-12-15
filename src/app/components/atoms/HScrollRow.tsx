"use client";

import { ReactNode, useRef } from "react";

import { useHorizontalOverflow } from "@app/hooks/useHorizontalOverflow";
import { H_SCROLL_ROW } from "@app/utils/hScrollRow";

/*
 * 横スクロール行。中身が実際に横へ溢れているときだけ overflow-x-auto にする。
 *
 * HeroUI の Modal は iOS で、overflow スタイル(auto/scroll)を持つのに実際には溢れていない
 * 要素から始まるスワイプを preventDefault で殺す(react-aria の usePreventScroll が
 * ページのラバーバンドを抑止する際の副作用)。溢れていないときに overflow-x-auto のままだと、
 * この行に指を置いた縦スワイプがモーダルのスクロールに繋がらず「スクロールが効かない」状態になる。
 * 溢れていないときは overflow-x-visible へ切り替えて、スワイプを親のスクロールへ通す。
 * (hidden にすると CSS 仕様で overflow-y が auto に計算され、判定に引っかかったまま。
 *  visible なら両軸 visible になり判定を外れる。溢れていないのでクリップ有無の視覚差もない)
 *
 * 溢れているときは H_SCROLL_ROW(縦はスクロールの箱にせず、列の上からの縦の動きを外へ渡す)にする。
 * overflow-x-auto だけだと縦も auto になり、iOS のモーダルでは列の上から本文を縦に送れない
 */
export default function HScrollRow({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // 測り方は useHorizontalOverflow(描画の前に毎回測る)
  const isOverflowing = useHorizontalOverflow(ref);

  return (
    <div
      ref={ref}
      className={`${isOverflowing ? H_SCROLL_ROW : "overflow-x-visible"} ${className}`}
    >
      {children}
    </div>
  );
}
