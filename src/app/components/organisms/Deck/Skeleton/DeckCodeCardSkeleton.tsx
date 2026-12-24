import { Skeleton } from "@heroui/react";

import DeckCodeCard from "@app/components/organisms/Deck/DeckCodeCard";

// boardレイアウト（デッキ画像→デッキコード）用スケルトン。実態のDeckCodeCardに合わせ、
// 画像とデッキコード行だけを並べる（チップ行は無い）。
// hideImage: デッキ画像を別所（ギャラリーのヒーロー画像）で表示する場合に true。
export default function DeckCodeCardSkeleton({
  hideImage = false,
}: { hideImage?: boolean } = {}) {
  return (
    <div className="flex w-full flex-col gap-2.5">
      {!hideImage && <Skeleton className="aspect-2/1 w-full rounded-lg" />}

      {/* デッキコード行 */}
      <Skeleton className="h-9 w-full rounded-lg" />
    </div>
  );
}

/*
 * デッキコードの無いデッキの骨格。画像の代わりに出る案内(「デッキのバージョンを作成しよう」など)を
 * 見えない形で敷き、同じ大きさの箱にする。案内の中身は押せるので、inert で触れないようにする。
 */
export function DeckCodeEmptySkeleton({ isArchived }: { isArchived: boolean }) {
  return (
    <Skeleton aria-hidden className="rounded-xl">
      <div inert>
        <DeckCodeCard deckcode={null} isArchived={isArchived} />
      </div>
    </Skeleton>
  );
}

/*
 * 使用したバージョンの登録されていない記録の「デッキ情報」の骨格。既存のバージョンを選ぶ案内か、
 * 新しいバージョンを作る案内のどちらかが出る(同じ高さ。DeckCodeCard の titleClassName)。
 */
export function UsedDeckEmptySkeleton() {
  return (
    <Skeleton aria-hidden className="rounded-xl">
      <div inert>
        <DeckCodeCard deckcode={null} totalVersionCount={1} />
      </div>
    </Skeleton>
  );
}
