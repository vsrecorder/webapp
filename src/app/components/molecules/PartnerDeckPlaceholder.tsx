import DeckSpritesSkeleton from "@app/components/molecules/Skeleton/DeckSpritesSkeleton";

// 相棒デッキ(PartnerDeckLink)のスプライト1体の一辺(px)。デッキ一覧のカード(DeckCard)と同じ大きさ
export const PARTNER_DECK_SPRITE_SIZE = 48;

/*
 * 相棒デッキのカード。デッキ一覧のカードと同じ白い面(ダークは content1)に置く。
 * 高さ(96px)は、灯火がスプライトの上下(24pxずつ)で薄れきる余地を持たせた値。
 * 実物と読み込み中とで共有する。
 */
export const PARTNER_DECK_CARD_CLASS =
  "mb-3 flex h-24 shrink-0 items-center gap-3 overflow-hidden rounded-xl bg-content1 pl-4 pr-3";

// 読み込み中の相棒デッキ。UserProfileCard の骨格と、自分で取りに行く間の両方で使う。
// 骨格はサーバ部品なので、"use client" の PartnerDeckLink とはファイルを分けている。
export function PartnerDeckPlaceholder() {
  return (
    <div
      className={`${PARTNER_DECK_CARD_CLASS} border border-default-200`}
      aria-hidden="true"
    >
      {/* スプライトの骨格は、デッキ一覧のカードと同じもの */}
      <DeckSpritesSkeleton />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="h-3 w-16 rounded-full bg-default-200 animate-pulse" />
        <div className="h-4 w-28 max-w-full rounded-md bg-default-300 animate-pulse" />
        <div className="h-1 w-full rounded-full bg-default-200 animate-pulse" />
        <div className="h-2.5 w-20 max-w-full rounded-full bg-default-200 animate-pulse" />
      </div>
    </div>
  );
}
