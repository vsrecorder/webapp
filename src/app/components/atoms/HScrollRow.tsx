"use client";

import { ReactNode, useRef } from "react";

import HScrollEdgeShadows from "@app/components/atoms/HScrollEdgeShadows";
import { useHorizontalOverflow } from "@app/hooks/useHorizontalOverflow";
import { useHorizontalScrollEdges } from "@app/hooks/useHorizontalScrollEdges";
import { H_SCROLL_ROW } from "@app/utils/hScrollRow";

// 端の影を出さない列で、端の測定(useHorizontalScrollEdges)に渡す空の ref
const NO_ELEMENT = { current: null };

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
type Props = {
  className?: string;
  children: ReactNode;
  /*
   * 左右の端に、隠れた中身がある側だけ影を重ねる(HScrollEdgeShadows)。
   * スクロールバーを出さない列で、横に送れることに気づけるようにする。
   * 影はスクロールする箱の外に置くので、箱を relative な要素で包む。箱の外側の余白
   * (カードの端まで広げる -mx-3 など)は、className ではなく wrapperClassName に書く。
   */
  edgeShadows?: boolean;
  wrapperClassName?: string;
};

export default function HScrollRow({
  className = "",
  children,
  edgeShadows = false,
  wrapperClassName = "",
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // 測り方は useHorizontalOverflow(描画の前に毎回測る)
  const isOverflowing = useHorizontalOverflow(ref);
  // 影を出さない列では測らない(空の ref を渡すと、フックは何も見張らない)
  const edges = useHorizontalScrollEdges(edgeShadows ? ref : NO_ELEMENT);

  const row = (
    <div
      ref={ref}
      className={`${isOverflowing ? H_SCROLL_ROW : "overflow-x-visible"} ${className}`}
    >
      {children}
    </div>
  );

  if (!edgeShadows) return row;

  return (
    <div className={`relative ${wrapperClassName}`}>
      {row}
      <HScrollEdgeShadows left={edges.left} right={edges.right} />
    </div>
  );
}
