// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import { DECK_LIST_SHAPE_COOKIE } from "@app/utils/deckListPrefs";
import {
  forgetInUseDeckList,
  readDeckListShapeValue,
  rememberDeckList,
  rememberHasArchivedDecks,
} from "@app/utils/deckListShape";

beforeEach(() => {
  document.cookie = `${DECK_LIST_SHAPE_COOKIE}=; path=/; max-age=0`;
});

describe("デッキ一覧の形を覚える", () => {
  it("タブごとに覚え、もう一方のタブの分は残す", () => {
    rememberDeckList("inuse", [true, false]);
    rememberDeckList("archived", [true]);
    expect(readDeckListShapeValue()).toBe("10.1");
    rememberDeckList("inuse", []);
    expect(readDeckListShapeValue()).toBe("e.1");
  });

  it("アーカイブ済みの有無だけ分かったときは、覚えている並びを壊さない", () => {
    rememberDeckList("inuse", []);
    rememberHasArchivedDecks(true);
    expect(readDeckListShapeValue()).toBe("e.+");

    rememberDeckList("archived", [false, true]);
    rememberHasArchivedDecks(true);
    expect(readDeckListShapeValue()).toBe("e.01");

    rememberHasArchivedDecks(false);
    expect(readDeckListShapeValue()).toBe("e.e");
    // 0件と覚えていたのに1件以上あると分かったら、並びは分からないに戻す
    rememberHasArchivedDecks(true);
    expect(readDeckListShapeValue()).toBe("e.+");
  });

  it("デッキを登録したら利用中の分だけ忘れる", () => {
    rememberDeckList("inuse", []);
    rememberDeckList("archived", [true]);
    forgetInUseDeckList();
    expect(readDeckListShapeValue()).toBe("-.1");
  });
});
