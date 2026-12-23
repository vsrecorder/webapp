import { Skeleton } from "@heroui/react";

/*
 * デッキのスプライト2体(48px。KizunaDeckSprites の既定の大きさ)の骨格。
 * デッキ一覧のカードと、ホームの相棒デッキで共有する。
 *
 * 実データ描画時のレイアウトシフトを避けるため、実物の PokemonSprite と同じ 48px スロットを
 * 隙間なく2つ並べる。中の丸は PokemonSprite が実際に見せるキャラ位置（枠いっぱいではなく、
 * やや小さめ・下端中央寄り）に合わせてスロット内の下端中央へ配置する。
 */
export default function DeckSpritesSkeleton() {
  return (
    <div className="flex items-center shrink-0">
      {[0, 1].map((i) => (
        <div key={i} className="relative h-12 w-12">
          <Skeleton className="absolute bottom-0 left-1/2 h-10 w-10 -translate-x-1/2 rounded-full" />
        </div>
      ))}
    </div>
  );
}
