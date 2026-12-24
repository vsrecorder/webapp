import { readClientCookie, writeClientCookie } from "@app/utils/clientCookie";
import {
  DECK_LIST_SHAPE_COOKIE,
  DECK_LIST_SHAPE_COOKIE_MAX_AGE,
  DeckListShape,
  DecksTab,
  formatDeckListShape,
  parseDeckListShape,
} from "@app/utils/deckListPrefs";

/*
 * デッキ一覧の形をブラウザの cookie に覚える(何のためかは deckListPrefs の DECK_LIST_SHAPE_COOKIE)。
 */

export function readDeckListShapeValue(): string {
  return readClientCookie(DECK_LIST_SHAPE_COOKIE) ?? "";
}

function update(change: (shape: DeckListShape) => DeckListShape): void {
  const current = readDeckListShapeValue();
  const next = formatDeckListShape(change(parseDeckListShape(current)));
  if (next === current) return;

  writeClientCookie(DECK_LIST_SHAPE_COOKIE, next, DECK_LIST_SHAPE_COOKIE_MAX_AGE);
}

// 表示した一覧を覚える。hasCodes は先頭から順に、デッキコードがあるか
export function rememberDeckList(tab: DecksTab, hasCodes: boolean[]): void {
  update((shape) =>
    tab === "inuse"
      ? { ...shape, inuse: hasCodes }
      : { ...shape, archived: hasCodes, hasArchived: hasCodes.length > 0 },
  );
}

// アーカイブ済みの有無だけが分かったとき。並びを覚えていれば残す
export function rememberHasArchivedDecks(hasArchived: boolean): void {
  update((shape) => {
    if (!hasArchived) return { ...shape, archived: [], hasArchived };
    return { ...shape, archived: shape.archived?.length ? shape.archived : null, hasArchived };
  });
}

/*
 * 利用中の一覧を忘れる。一覧の外(記録の作成など)でデッキを登録したときに呼ぶ。
 * 忘れないと、最初のデッキを登録した人の一覧で、0件の形の骨格が一度出てしまう。
 */
export function forgetInUseDeckList(): void {
  update((shape) => ({ ...shape, inuse: null }));
}
