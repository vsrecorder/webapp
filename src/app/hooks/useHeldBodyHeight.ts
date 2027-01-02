"use client";

import { useCallback, useRef, type RefObject } from "react";

import { findScrollContainer } from "@app/hooks/useFollowExpansion";

/*
 * モーダルの本文(スクロールする箱)の高さを、いまの高さに留める・外す。
 *
 * 中身に合わせて高さの決まるモーダルで、中身が一時的に増えるあいだ大きさを変えないために使う。
 * rootRef は本文の中の要素。本文は、そこから外へたどって最初に見つかるスクロールの箱とする。
 *
 * height ではなく flex で留めるのは、画面の向きが変わるなどしてモーダルの上限の高さが下がったときに、
 * 本文が縮んで収まれるようにするため。
 */
export function useHeldBodyHeight(rootRef: RefObject<HTMLElement | null>) {
  const heldRef = useRef<HTMLElement | null>(null);

  const hold = useCallback(() => {
    // 閉じ切る前に開き直したときは、留めたままの高さを使う
    if (heldRef.current || !rootRef.current) return;

    const body = findScrollContainer(rootRef.current);
    if (!body) return;

    // 留められるのは、縦に並べる箱(モーダル本体)の中に置かれた本文だけ。モーダルを丸ごと送る形
    // (横向きのスマホ。utils/modal.ts の SHORT_WIDE_MODAL_CLASS_NAMES)では、最寄りのスクロールの箱が
    // モーダルの外枠になる。外枠は留める相手ではないので触らない(モーダルは中身に合わせて伸び、外枠で送る)
    const parent = body.parentElement;
    if (!parent || !getComputedStyle(parent).display.includes("flex")) return;

    // 開くときの拡大のアニメーションの影響を受けない、配置上の高さで測る
    body.style.flex = `0 1 ${getComputedStyle(body).height}`;
    heldRef.current = body;
  }, [rootRef]);

  const release = useCallback(() => {
    if (!heldRef.current) return;

    heldRef.current.style.flex = "";
    heldRef.current = null;
  }, []);

  return { hold, release };
}
