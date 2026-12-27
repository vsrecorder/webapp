import type { Metadata } from "next";
import { cookies } from "next/headers";

import { auth } from "@app/auth";
import { redirectToSignIn, type SearchParams } from "@app/utils/signInReturnServer";

import TemplateDecks from "@app/components/templates/Decks";

import { DeckListViewProvider } from "@app/hooks/useDeckListView";
import {
  DECK_LIST_SORT_COOKIE,
  DECK_LIST_VIEW_COOKIE,
  DECKS_SELECTED_TAB_COOKIE,
  parseDeckListSort,
  parseDeckListView,
  parseDecksTab,
} from "@app/utils/deckListPrefs";
import { deckListFilterKey, parseDeckListFilterFromSearchParams } from "@app/utils/deckListFilter";
import { getDecksInitialData } from "@app/utils/deckListServer";

type Props = {
  searchParams: Promise<SearchParams>;
};

// タブ・履歴・アクセス解析で画面を見分けられるよう、題名だけ持たせる(サイト名はルートの template が付ける)
export const metadata: Metadata = {
  title: "デッキ一覧",
  // 本人のデッキを並べる非公開ページ
  robots: {
    index: false,
    follow: false,
  },
};

export default async function Page({ searchParams }: Props) {
  const session = await auth();
  const params = await searchParams;
  if (!session) {
    redirectToSignIn("/decks", params);
  }

  // 表示モード(リスト/ギャラリー)・選択中タブ・並び順は cookie に保存されている。サーバ描画の時点で
  // その形で描き、ハイドレーション後に一覧が組み替わって見えないようにする(deckListPrefs 参照)
  const store = await cookies();
  const view = parseDeckListView(store.get(DECK_LIST_VIEW_COOKIE)?.value);
  const tab = parseDecksTab(store.get(DECKS_SELECTED_TAB_COOKIE)?.value) ?? "inuse";
  // 並び順も cookie から読む(1ページ目をその並びで取る)
  const sort = parseDeckListSort(store.get(DECK_LIST_SORT_COOKIE)?.value);

  // 1ページ目・きずな・戦績はサーバで取って HTML に載せる。
  // クライアントで取るとハイドレーション後の往復ぶん表示が遅れる。取れなければクライアントが取り直す
  // 絞り込みの条件は URL に持たせている(utils/deckListFilter)。1ページ目もその条件で取る
  const filter = parseDeckListFilterFromSearchParams(params);
  const initial = await getDecksInitialData(
    session.user.id,
    tab === "archived",
    deckListFilterKey(filter),
    sort,
  );

  return (
    <DeckListViewProvider initialView={view}>
      <TemplateDecks
        userId={session.user.id}
        initial={initial}
        initialTab={tab}
        initialFilter={filter}
        initialSort={sort}
      />
    </DeckListViewProvider>
  );
}
