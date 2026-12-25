// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { DECK_LIST_SORT_COOKIE } from "@app/utils/deckListPrefs";
import { readDeckListSort, writeDeckListSort } from "@app/utils/deckListSort";

/*
 * デッキ一覧の並び順の読み書き(保存先は cookie)。
 * サーバ描画も同じ cookie を読むので、書いた値がそのまま次の表示の並びになる。
 */

const cookieValue = () => new RegExp(`${DECK_LIST_SORT_COOKIE}=([^;]*)`).exec(document.cookie)?.[1];

afterEach(() => {
  document.cookie = `${DECK_LIST_SORT_COOKIE}=; path=/; max-age=0`;
});

describe("デッキ一覧の並び順の cookie", () => {
  it("覚えていなければ既定(登録が新しい順)", () => {
    expect(readDeckListSort()).toBe("");
  });

  it("書いた並びを読める", () => {
    writeDeckListSort("recent");
    expect(cookieValue()).toBe("recent");
    expect(readDeckListSort()).toBe("recent");

    writeDeckListSort("matches");
    expect(readDeckListSort()).toBe("matches");
  });

  it("既定に戻すと cookie を消す(無いのと同じ意味なので残さない)", () => {
    writeDeckListSort("matches");
    writeDeckListSort("");

    expect(cookieValue()).toBeUndefined();
    expect(readDeckListSort()).toBe("");
  });

  it("知らない値は既定として読む(cookie は誰でも書き換えられる)", () => {
    document.cookie = `${DECK_LIST_SORT_COOKIE}=name; path=/`;
    expect(readDeckListSort()).toBe("");
  });
});
