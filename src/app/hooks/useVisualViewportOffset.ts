"use client";

import { useEffect } from "react";

/*
 * iOS で入力欄にフォーカスすると、Safari はキーボードに隠れないよう
 * レイアウトビューポートごとページを押し上げることがある(visualViewport.offsetTop > 0)。
 * position:fixed はレイアウトビューポート基準のため、ボトムシートは可視領域から上へずれ、
 * シート上部が画面外に隠れる。react-aria(HeroUI Modal)はウィンドウのパンを抑止しているので、
 * ユーザーのスクロールでは戻せない。
 *
 * この offsetTop を CSS 変数 --vv-offset-top へ反映し、モーダルの wrapper を translate-y で
 * 追従させることで、シート全体を常に可視領域内へ収める。
 *
 *   useVisualViewportOffset(isOpen);
 *
 *   <Modal classNames={{ wrapper: "translate-y-[var(--vv-offset-top,0px)]" }} />
 */
export function useVisualViewportOffset(isEnabled: boolean) {
  useEffect(() => {
    const viewport = typeof window !== "undefined" ? window.visualViewport : null;
    if (!isEnabled || !viewport) return;

    const root = document.documentElement;

    /*
     * 値が変わらないときは書かない。<html> の CSS 変数はページの全要素が継ぐので、書くたびに
     * ブラウザは全要素のスタイルを計算し直す。以前はマウント時に必ず「0px」を書いていて、
     * ハイドレーション直後(いちばんタップが来やすい時)に、どのページでもこの計算が 1 回走っていた
     * (CPU 4 倍絞りで約 90ms。2027-01-02 の実測)。変数が未設定のあいだは CSS 側の既定値
     * (var(--vv-offset-top, 0px))が効くので、「未設定」と「0px」は同じ見た目になる。
     */
    let written = root.style.getPropertyValue("--vv-offset-top") || "0px";

    const update = () => {
      const next = `${Math.max(0, Math.round(viewport.offsetTop))}px`;
      if (next === written) return;

      written = next;
      root.style.setProperty("--vv-offset-top", next);
    };

    update();

    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);

    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      root.style.removeProperty("--vv-offset-top");
    };
  }, [isEnabled]);
}
