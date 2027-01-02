"use client";

import { useMemo, useRef } from "react";

import type { AccordionItemProps } from "@heroui/react";
import { useMotionValue, useWillChange } from "framer-motion";

type MotionProps = NonNullable<AccordionItemProps["motionProps"]>;

/*
 * 開閉の動き。
 *
 * HeroUI の既定は、開き始めた瞬間に枠(section)の overflow-y を hidden から unset へ切り替える。
 * 高さは 0 から伸びていく途中なので、中身がそのままの高さで枠からはみ出し、
 * スクロールできる量(scrollHeight)だけが最初の1フレームで増える。その結果:
 *
 *   - 開いて末尾までスクロール → 閉じる → 開き直す、で Chrome が閉じる前のスクロール位置を
 *     1フレームで戻す。枠はまだ高さ 0 なので、位置だけ飛んでから中身が伸びてくる
 *     (実測: 高さ 0px のまま 264px 進む。ページでもモーダルでも起きる)
 *   - はみ出した中身が、下に続く要素の上へ薄く重なって見える
 *   - 行き先を scrollHeight から出すスクロール処理が、最初のフレームで行き先まで飛ぶ
 *
 * 開いている途中は overflow-y: clip で枠の中に収め、開き切ってから unset に戻す。
 * これで scrollHeight は枠の伸びどおりに増える(モーダルでは位置の戻りも枠の伸びに沿う)。
 *
 * hidden ではなく clip にする理由: 片方の軸を hidden にすると、もう片方の visible が auto に
 * 計算される。iOS のモーダルは「overflow が auto なのに溢れていない要素」から始まるスワイプを
 * 殺すので、開いている間じゅう中身の上でスクロールできなくなる。clip はもう片方の軸を変えない。
 * 開き切ったあと unset に戻すのは、中身のフォーカスリングや影を切らないため(HeroUI の既定と同じ)。
 *
 * 高さと不透明度の動きは HeroUI の既定(TRANSITION_VARIANTS.collapse)と同じ値。
 */
const VARIANTS: MotionProps["variants"] = {
  enter: {
    opacity: 1,
    height: "auto",
    overflowY: "clip",
    transition: {
      height: { type: "spring", bounce: 0, duration: 0.3 },
      opacity: { duration: 0.4 },
    },
    transitionEnd: { overflowY: "unset" },
  },
  exit: {
    opacity: 0,
    height: 0,
    overflowY: "hidden",
    transition: { duration: 0.3 },
  },
};

/*
 * HeroUI の AccordionItem に渡す開閉アニメーション(motionProps)。アコーディオンには必ずこれを渡す。
 * 1つの AccordionItem につき1回呼ぶ(枠の高さを持つので、使い回さない)。
 *
 * 動きの中身は上の VARIANTS。加えて、閉じ始める直前に枠の高さを "auto" から実際の px へ置き換える。
 *
 * framer-motion は "auto" → 0 のように単位の違う値の間を動かすとき、枠を一瞬だけ行き先の高さ(0)にして
 * 測り、元の高さへ戻してから動かし始める。画面には出ないが、そのあいだに中身が短くなるので、
 * ブラウザがスクロール位置を切り詰める。戻されるのはページのスクロール位置だけで、モーダルの本文のように
 * 中で送っている箱は戻らない。閉じると中身が収まる(スクロールが要らなくなる)高さの画面では、
 * 閉じ始めの1コマで先頭まで飛び、見出しが下へ跳ねてから中身だけが消えていくように見えた
 * (Android の実機の録画。幅 360px・高さ 860px の実測で、1コマで 155px)。
 *
 * 両方とも数値なら測らずに動くので、スクロール位置は枠が縮むぶんだけ、なめらかに詰まる。
 */
export function useAccordionMotion(): MotionProps {
  const sectionRef = useRef<HTMLElement>(null);
  // 閉じているときの高さで始める。開いた状態で始まるときは framer-motion が "auto" を入れる
  const height = useMotionValue<number | string>(0);
  // style を渡すと HeroUI の既定の style(willChange だけ)が置き換わるので、同じものを足しておく
  const willChange = useWillChange();

  return useMemo(() => {
    const motionProps = {
      // 型の上では省かれているが、HeroUI はそのまま枠(section)へ渡す
      ref: sectionRef,
      variants: VARIANTS,
      style: { height, willChange },
      // 高さの行き先を決める前に呼ばれる
      onAnimationStart: (definition) => {
        // 開いている途中で閉じたときは、もう数値になっている
        if (definition !== "exit" || height.get() !== "auto" || !sectionRef.current) return;
        height.jump(parseFloat(getComputedStyle(sectionRef.current).height) || 0);
      },
    } satisfies MotionProps & { ref: typeof sectionRef };

    return motionProps;
  }, [height, willChange]);
}
