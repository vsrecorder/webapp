import { cookies } from "next/headers";

import DeckListPageSkeleton from "@app/components/organisms/Deck/Skeleton/DeckListPageSkeleton";
import { DeckListViewProvider } from "@app/hooks/useDeckListView";
import {
  DECK_LIST_SHAPE_COOKIE,
  DECK_LIST_SORT_COOKIE,
  DECK_LIST_VIEW_COOKIE,
  DECKS_SELECTED_TAB_COOKIE,
  parseDeckListSort,
  parseDeckListView,
  parseDecksTab,
} from "@app/utils/deckListPrefs";

// /decks の Suspense 境界。実ページ(TemplateDecks)と同じ枠の骨格を即座に見せ、
// サーバレンダリング待ちの間に画面が固まって見えるのを防ぐ。
//
// 骨格の形(リスト/ギャラリー、★の有無、枚数)は実ページと同じく cookie から決める。
// ハードロードでは fallback はハイドレーションされないので、ここで読まないと常に既定の形になる
export default async function Loading() {
  const store = await cookies();
  const view = parseDeckListView(store.get(DECK_LIST_VIEW_COOKIE)?.value);
  const tab = parseDecksTab(store.get(DECKS_SELECTED_TAB_COOKIE)?.value) ?? "inuse";

  return (
    <DeckListViewProvider initialView={view}>
      <DeckListPageSkeleton
        initialTab={tab}
        initialShape={store.get(DECK_LIST_SHAPE_COOKIE)?.value}
        initialSort={parseDeckListSort(store.get(DECK_LIST_SORT_COOKIE)?.value)}
      />
    </DeckListViewProvider>
  );
}
