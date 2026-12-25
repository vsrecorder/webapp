import { deleteClientCookie, readClientCookie, writeClientCookie } from "@app/utils/clientCookie";
import {
  DECK_LIST_SORT_COOKIE,
  DECK_LIST_SORT_COOKIE_MAX_AGE,
  DeckListSort,
  parseDeckListSort,
} from "@app/utils/deckListPrefs";

/*
 * デッキ一覧の並び順の、ブラウザ側の読み書き(保存先は cookie。deckListPrefs)。
 *
 * サーバ描画(decks/(index)/page.tsx)は同じ cookie を読んで、1ページ目をその並びで取る。
 * 一覧本体(templates/Decks)は、アプリの中の移動で現れたときにここから読み直す
 * (ルーターが使い回すサーバ描画は、並びを変える前のものかもしれない。タブ(decksSelectedTab)と同じ)。
 */

export type { DeckListSort };

// ブラウザで並び順を読む。サーバや cookie が使えない環境では既定(登録が新しい順)
export function readDeckListSort(): DeckListSort {
  try {
    return parseDeckListSort(readClientCookie(DECK_LIST_SORT_COOKIE));
  } catch {
    return "";
  }
}

// 並び順を保存する。既定(登録が新しい順)は cookie を消す(無いのと同じ意味なので残さない)
export function writeDeckListSort(sort: DeckListSort): void {
  if (sort === "") deleteClientCookie(DECK_LIST_SORT_COOKIE);
  else writeClientCookie(DECK_LIST_SORT_COOKIE, sort, DECK_LIST_SORT_COOKIE_MAX_AGE);
}
