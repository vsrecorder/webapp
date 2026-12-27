"use client";

import { useEffect, useRef, useState } from "react";

import { deckImageUrl } from "@app/utils/deckImage";

type Props = {
  // デッキコード（画像URLの生成に使う）。無いデッキは空の枠だけを描く
  code: string | undefined;
};

/*
 * デッキ選択(react-select)の候補1件の中に出す、デッキ画像(2:1の横長)。
 *
 * 候補はメニューを開いたタップの中で全件が同期で描かれる。ここに HeroUI の <Image> と
 * <Skeleton> を件数ぶん並べると、部品の計算と、流れる骨格のアニメーションの分だけ
 * 開く1回が重くなる(本番ビルド・CPU 4 倍絞り・デッキ 21 件の実測で、開くタップが
 * 216〜264ms。2026-12-28)。候補の中は素の <img> と動かない下地だけにして軽くする。
 *
 * loading="lazy" なので、メニューの見えている範囲に近い候補の画像から読み込む
 * (以前は開いた瞬間に全件を読みに行っていた)。
 */
export default function DeckOptionImage({ code }: Props) {
  const [loaded, setLoaded] = useState(false);
  const imageRef = useRef<HTMLImageElement | null>(null);

  // キャッシュ済みの画像は、React が onLoad を張る前に読み終わっていることがある。
  // そのときは load が二度と飛ばないので、描いた直後に complete を見て決着を拾う
  // (ZoomableDeckImage と同じ考え方)。
  useEffect(() => {
    const img = imageRef.current;
    setLoaded(!!img?.complete && img.naturalWidth > 0);
  }, [code]);

  return (
    <div className="relative w-full aspect-2/1 overflow-hidden">
      {code && !loaded && (
        // 読み込み中の下地。色は HeroUI の Skeleton と同じ(流れる光は付けない)
        <div
          data-testid="deck-option-image-placeholder"
          className="absolute inset-0 rounded-lg bg-content3 dark:bg-content2"
        />
      )}
      {code && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imageRef}
          alt={code}
          src={deckImageUrl(code)}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          // 読み終わるまで・読めなかったときは伏せる(壊れた画像のアイコンと alt を出さない)
          className={`h-full w-full object-cover ${loaded ? "" : "opacity-0"}`}
        />
      )}
    </div>
  );
}
