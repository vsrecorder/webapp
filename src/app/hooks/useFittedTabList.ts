"use client";

import { useRef } from "react";

import { useHorizontalOverflow } from "@app/hooks/useHorizontalOverflow";
import { H_SCROLL_ROW_AXIS } from "@app/utils/hScrollRow";

/*
 * モーダルの中に置くタブ(HeroUI の Tabs)の列を、収まっている間だけスクロールの箱でなくす。
 *
 *   const { tabListRef, tabListFitClass } = useFittedTabList();
 *   <Tabs ref={tabListRef} classNames={{ tabList: tabListFitClass }}>…</Tabs>
 *
 * HeroUI の既定はタブの列に overflow-x-scroll を付ける。モーダルの中では、overflow の指定を持つのに
 * 実際にははみ出していない要素から始めたスワイプを、iOS で react-aria(usePreventScroll)が止めるので、
 * タブの上や隙間に指を置くとモーダルが縦に動かなくなる。そのため収まっている間は overflow-x-visible で打ち消す。
 *
 * ただし常に打ち消すと、幅の狭い端末(320〜360px)でタブが収まらないときに、はみ出した分を横に送れなくなる
 * (デッキの記録一覧モーダルの「自由形式」が画面の外に出ていた・対戦分析の「レギュレーションマーク」が
 * 枠からはみ出していた。2026-12-13)。はみ出している間は既定の横スクロールに戻す。
 * はみ出していれば、その上から始めたスワイプは止められない。
 * はみ出している間は、縦をスクロールの箱にしない指定も足す(H_SCROLL_ROW_AXIS)。既定の overflow-x-scroll だけだと
 * 縦も auto になり、iOS ではタブの上から始めた縦の動きを列が受け取って、モーダルの本文を縦に送れない。
 *
 * Tabs の ref はタブの列(tabList)の要素に付く。タブはこのフックを呼ぶ部品の描画と同じときに現れること
 * (はみ出しは、呼ぶ部品の描画のたびと、列の大きさが変わったときに測り直す)。
 */
export function useFittedTabList() {
  const tabListRef = useRef<HTMLDivElement>(null);
  const isOverflowing = useHorizontalOverflow(tabListRef);

  return { tabListRef, tabListFitClass: isOverflowing ? H_SCROLL_ROW_AXIS : "overflow-x-visible" };
}
