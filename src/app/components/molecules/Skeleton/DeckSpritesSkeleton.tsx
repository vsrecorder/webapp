import { Skeleton } from "@heroui/react";

/*
 * デッキのスプライト2体の骨格。デッキ一覧のカード・ホームの相棒デッキ(48px)と、
 * デッキ詳細(52px)・記録詳細の使用デッキと対戦相手(44px)で共有する。size は実物(KizunaDeckSprites)に渡す値と同じにする。
 *
 * 実データ描画時のレイアウトシフトを避けるため、実物の PokemonSprite と同じ大きさのスロットを
 * 隙間なく2つ並べる。中の丸は PokemonSprite が実際に見せるキャラ位置（枠いっぱいではなく、
 * やや小さめ・下端中央寄り）に合わせてスロット内の下端中央へ配置する。
 */
export default function DeckSpritesSkeleton({ size = 48 }: { size?: number } = {}) {
  return (
    <div className="flex items-center shrink-0">
      {[0, 1].map((i) => (
        <div key={i} className="relative" style={{ width: size, height: size }}>
          <Skeleton className="absolute bottom-0 left-1/2 h-5/6 w-5/6 -translate-x-1/2 rounded-full" />
        </div>
      ))}
    </div>
  );
}
