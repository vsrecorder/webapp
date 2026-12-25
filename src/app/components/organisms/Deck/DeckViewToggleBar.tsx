"use client";

import { useFixedBarAlignment } from "@app/hooks/useFixedBarAlignment";

/*
 * リスト/ギャラリー切り替えバーの「入れ物」。
 * 中身は2段(1段目が状態切替・表示切替、2段目が絞り込みのボタンとチップ。並びは deckListFilterBarLayout)。
 * バーの高さは実測して空き枠へ写すので、段が増えてもここの数値は変えなくてよい。
 *
 * 中身（読み込み中はスケルトン、読み込み後は実際のトグル）だけを差し替えられるよう
 * 分けてある。Suspense の fallback (decks/(index)/loading.tsx) と実体 (Decks.tsx) の双方が
 * これを使うことで、両者のバーの位置・高さ・空き枠が構造的に必ず一致する。
 *
 * 以前は fallback 側がバーを通常フローに置いていたため、実体へ切り替わった瞬間に
 * バーが fixed の貼り付き位置へ跳び、同時にカード一覧も下へずれていた
 * （実測でバーが12px上・一覧が8px下）。同じ骨格を共有してこのズレを無くしている。
 *
 * バーはヘッダーのすぐ下に貼り付く。2026-12-25 までは、あいだに「自分のデッキ｜みんなの公開デッキ」の
 * 固定セグメント(高さ 2.5rem)があり、バーはその下端(top-25 / lg:top-39)に貼り付いていた。
 * みんなの公開デッキの提供を終了してセグメントを外したので、そのぶん上へ詰めてある。
 */
export default function DeckViewToggleBar({ children }: { children: React.ReactNode }) {
  const { slotRef, barRef, slotHeight } = useFixedBarAlignment();

  return (
    <div className="w-full">
      {/* 流れの中に残す空き枠。バーの横位置・横幅の基準になり、
          同時に fixed で抜けたぶんの高さを埋めてカードの重なりを防ぐ。
          高さの既定値は 0。バーが fixed になるまで（サーバ描画〜ハイドレーション）は
          バー自身が流れの中で場所を取るため、ここで埋めると二重になる。

          負の上マージンは、実測で入る marginTop（バーの貼り付き位置と、
          空き枠が流れの中で本来始まる位置との差）の既定値。これが無いと
          ハイドレーションで marginTop が入った瞬間に一覧が跳ねる。
          値は上の余白の合計から決まる:
            〜lg : pt-14(56) + pt-2(8) + pt-2(8) = 72px → top-14(56) - 72 = -16px
            lg〜 : pt-28(112) + pt-2(8) + pt-2(8) = 128px → lg:top-28(112) - 128 = -16px
          どちらも -mt-4。あくまで近似で、ハイドレーション後は実測値が上書きする。
          上の余白（Layout の pt-14/lg:pt-28 や templates/Decks の pt-2）や
          バーの top を変えるときはここも合わせること。 */}
      <div
        ref={slotRef}
        aria-hidden
        className="-mt-4"
        style={{ height: slotHeight }}
      />
      {/* 半透明にすると下を流れるカードが透けて揺らいで見えるため、背景は不透明にする。
          地色はページのドット背景と同じにして、境目が出ないようにする。
          position は付けない。実測が入るまでは流れの中に置き、幅を親（＝カード列と
          同じ枠）から決めさせる。fixed 化は sync が行う（理由はそちらのコメント）。
          top / z-40 は fixed になって初めて効くので、先に書いておいてよい。
          top はヘッダーの下端(h-14 / lg は非対応バナーが乗って h-28。utils/headerBar.ts):
            〜lg: top-14(56px) / lg〜: top-28(112px)
          ヘッダーとのあいだにすき間を作らない(作ると、スクロールで上へ流れるカードがすき間から
          見える)。中身はヘッダーから 4px 下(pt-1)に置く。記録一覧のタブと同じ位置・同じ縦幅(40px)になり、
          2段目の絞り込みのボタンの位置も記録一覧とそろう。 */}
      <div ref={barRef} className="app-dot-bg-plain top-14 lg:top-28 z-40 pt-1 pb-2">
        {children}
      </div>
    </div>
  );
}
