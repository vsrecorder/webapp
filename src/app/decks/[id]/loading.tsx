import DeckDetailSkeleton from "@app/components/organisms/Deck/Skeleton/DeckDetailSkeleton";
import { isValueMeterEnabled } from "@app/utils/featureFlags";

// /decks/[id] の Suspense 境界。実体(DeckById)と同じ並びの骨格を出す。
//
// 一覧(/decks)の page と loading は decks/(index)/ に分けてある。decks/ の直下に loading を
// 置くと詳細ページにも効き、詳細を開いたときに一覧の骨格が先に出てしまう
// (records・cityleague_results と同じ分け方)。
export default function Loading() {
  return <DeckDetailSkeleton valueMeterEnabled={isValueMeterEnabled()} />;
}
