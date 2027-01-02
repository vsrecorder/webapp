"use client";

import { useEffect, useRef, type RefObject } from "react";

// 展開アニメーション(framer-motion)の所要時間。TRANSITION_VARIANTS.collapse の
// height は duration 0.3s の spring なので、それより少しだけ長く見る。
const EXPAND_DURATION_MS = 340;

// アコーディオンの下に残る高さがこれ以下なら「余白だけ」とみなし、開いたときに
// その余白まで見せる(スクロール領域の一番下まで届く)。置き場所の下余白(pb-5=20px)とモーダル本体の
// padding を足しても収まる値。これより大きければ後続の内容があるので、下端までにとどめる。
const TRAILING_SPACE_MAX_PX = 64;

// 実際に動くスクロールコンテナ(overflow を持つ最も近い祖先)を探す。
// 見つからなければ null を返し、呼び出し側でウィンドウスクロールにフォールバックする。
export function findScrollContainer(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;

  while (node && node !== document.body) {
    const { overflowY } = window.getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
    node = node.parentElement;
  }

  return null;
}

/*
 * アコーディオンを開いたとき、下端が隠れないよう、伸びに合わせてスクロールする。
 *
 * rootRef はアコーディオンを包む要素。開く操作で follow を、閉じる操作で stop を呼ぶ。
 * follow は、開いた中身がまだ高さに入っていないうち(開閉の状態を変えるのと同じ処理の中)に呼ぶ。
 */
export function useFollowExpansion(rootRef: RefObject<HTMLElement | null>) {
  const followRafRef = useRef<number | null>(null);
  // 開いたときに下端の先まで見せる余白の高さ(余白だけでなければ 0)
  const trailingSpaceRef = useRef(0);

  /*
   * 展開のあいだ、スクロール領域のスクロールアンカリングを止める。
   *
   * HeroUI は開き始めた瞬間に枠(section)の overflow を外すので、高さ 0 の枠から
   * 中身がそのままの高さではみ出し、スクロールできる量だけが先に増える。スクロールが
   * 末尾にあると、Chrome はここで位置を「補正」し、枠がまだ伸びていないのに最初の
   * 1フレームで末尾まで飛ばす(実測: 高さ 0px のまま 5px → 176px。そのあと枠が伸び切るまで
   * 止まって見え、開く動きが引っかかる)。JS は何も書いておらず、scroll イベントだけが来る。
   * 位置合わせは follow が枠の伸びに合わせて行うので、ブラウザの補正は要らない。
   *
   * アコーディオン自身に overflow-anchor: none を付けても効かない(基準に選ばれるのは
   * 枠の外の要素)。スクロール領域の側で止め、展開が終わったら元へ戻す。
   */
  const anchorRestoreRef = useRef<(() => void) | null>(null);

  const suspendScrollAnchoring = () => {
    if (anchorRestoreRef.current) return;

    const root = rootRef.current;
    const container = root ? findScrollContainer(root) : null;
    if (!container) return;

    const previous = container.style.overflowAnchor;
    container.style.overflowAnchor = "none";
    anchorRestoreRef.current = () => {
      container.style.overflowAnchor = previous;
    };
  };

  const resumeScrollAnchoring = () => {
    anchorRestoreRef.current?.();
    anchorRestoreRef.current = null;
  };

  const stop = () => {
    if (followRafRef.current !== null) {
      window.cancelAnimationFrame(followRafRef.current);
      followRafRef.current = null;
    }
    resumeScrollAnchoring();
  };

  // 展開の途中で外されたときの後片付け(追従を止め、アンカリングを元へ戻す)
  useEffect(
    () => () => {
      if (followRafRef.current !== null) window.cancelAnimationFrame(followRafRef.current);
      anchorRestoreRef.current?.();
    },
    [],
  );

  // アコーディオンの下端から、スクロールする中身の末尾までの残り(余白や後続の内容)。
  // 開く直前に測る。
  const measureTrailingSpace = () => {
    const root = rootRef.current;
    const container = root ? findScrollContainer(root) : null;
    if (!root || !container) return 0;

    const overflow = root.getBoundingClientRect().bottom - container.getBoundingClientRect().bottom;
    const untilEnd = container.scrollHeight - container.clientHeight - container.scrollTop;

    return Math.max(0, untilEnd - overflow);
  };

  // 下端がスクロールコンテナからはみ出ているぶんだけ、下方向に寄せる。
  //
  // 上方向には決して動かさない。scrollIntoView(block:"end") のように下端を「揃える」と、
  // 展開前は要素が小さいぶん上に戻され、展開後に今度は下がるので上下にバウンドする。
  // ここでは「はみ出ていたら、はみ出たぶんだけ下げる」に限定する。
  //
  // アコーディオンの下に残るのが余白だけなら、下端にその余白を足した位置まで見せる
  // (= 開き切ったときに一番下まで届く)。下端ちょうどで止めると、枠がフッターに
  // 貼り付いて見え、あと少しだけスクロールできる中途半端な位置になる。
  //
  // 行き先を「中身の末尾(scrollHeight)」から出してはいけない。展開が始まった瞬間、
  // 枠の高さはまだ 0 でも、はみ出した中身のぶんが scrollHeight に入る。末尾へ合わせると
  // 最初の1フレームで行き先まで飛び、枠が伸び切るまで止まって見える
  // (実測: 高さ 0px の時点でスクロールだけ 171px 進み、約 150ms 後に残りが動いた)。
  // 枠の下端は高さのアニメーションどおりに下がるので、それを基準にする。
  const scrollToShowWhole = () => {
    const root = rootRef.current;
    if (!root) return;

    const container = findScrollContainer(root);
    const bottom = root.getBoundingClientRect().bottom + trailingSpaceRef.current;
    const viewportBottom = container
      ? container.getBoundingClientRect().bottom
      : window.innerHeight;

    const overflow = bottom - viewportBottom;
    if (overflow <= 0) return;

    // 展開のあいだ毎フレーム呼ぶので、1回ぶんは数pxしか動かない。
    // ここで smooth を使うと、その数pxの移動それぞれが尾を引いて追従が遅れる。
    if (container) {
      // 開いた中身が箱より高いときは、見出しが箱の上端に着いたところで止める。下端まで追うと見出しが
      // 隠れて、閉じる操作ができる場所が見えなくなる
      const room = root.getBoundingClientRect().top - container.getBoundingClientRect().top;
      container.scrollTop += Math.max(0, Math.min(overflow, room));
      return;
    }

    window.scrollBy({ top: overflow });
  };

  /*
   * 展開に追従してスクロールする。
   *
   * 「展開後の高さを見込んで一度で動かす」やり方は成り立たない。押した時点の中身は
   * まだ高さ0で、スクロールコンテナ自身もまだ伸びていないため、見込み値を足しても
   * その位置までスクロールできない(実測: 押した直後の呼び出しは空振りし、
   * 保険の340msタイマーだけが効いて、展開し終えてから127px動いていた)。
   * 「展開 → 一拍おいてガクッとスクロール」の二段の動きに見えるのはこれが原因。
   *
   * 高さが伸びるあいだ毎フレーム測って、はみ出たぶんだけ即時に寄せる。
   * 1フレームの移動は数pxなので、伸びる動きとスクロールが1つの動きとして見える。
   */
  const follow = () => {
    stop();

    // 下に残る余白は、開く前(中身がまだ高さに入っていない今)に測っておく。
    const trailing = measureTrailingSpace();
    trailingSpaceRef.current = trailing <= TRAILING_SPACE_MAX_PX ? trailing : 0;

    const start = performance.now();
    const step = () => {
      scrollToShowWhole();

      if (performance.now() - start < EXPAND_DURATION_MS) {
        followRafRef.current = window.requestAnimationFrame(step);
        return;
      }
      followRafRef.current = null;
      resumeScrollAnchoring();
    };

    suspendScrollAnchoring();
    followRafRef.current = window.requestAnimationFrame(step);
  };

  return { follow, stop };
}
