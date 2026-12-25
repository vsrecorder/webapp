import { describe, expect, it } from "vitest";

import {
  DECK_LIST_SHAPE_LIMIT,
  DECK_LIST_SORT_OPTIONS,
  deckListSortShortLabel,
  formatDeckListShape,
  parseDeckListSort,
  parseDeckListShape,
  parseDeckListView,
  parseDecksTab,
  readCookieValue,
} from "@app/utils/deckListPrefs";

describe("readCookieValue", () => {
  it("名前で値を取り出す(前後の空白・複数の cookie・URL エンコード)", () => {
    expect(readCookieValue("a=1; deckListView=list; b=2", "deckListView")).toBe("list");
    expect(readCookieValue("deckListView=%E3%81%82", "deckListView")).toBe("あ");
    expect(readCookieValue("x=a=b", "x")).toBe("a=b");
  });

  it("無ければ null。名前の前方一致では拾わない", () => {
    expect(readCookieValue("", "deckListView")).toBeNull();
    expect(readCookieValue(null, "deckListView")).toBeNull();
    expect(readCookieValue("deckListViewX=list", "deckListView")).toBeNull();
    expect(readCookieValue("xdeckListView=list", "deckListView")).toBeNull();
  });

  it("壊れたエンコードは null(例外にしない)", () => {
    expect(readCookieValue("v=%E3%81", "v")).toBeNull();
  });
});

describe("parseDeckListView / parseDecksTab", () => {
  it("既知の値だけを通す", () => {
    expect(parseDeckListView("list")).toBe("list");
    expect(parseDeckListView("gallery")).toBe("gallery");
    expect(parseDeckListView("grid")).toBeNull();
    expect(parseDeckListView(undefined)).toBeNull();
    expect(parseDecksTab("archived")).toBe("archived");
    expect(parseDecksTab("inuse")).toBe("inuse");
    expect(parseDecksTab("")).toBeNull();
  });
});

describe("parseDeckListShape / formatDeckListShape", () => {
  const UNKNOWN = { inuse: null, archived: null, hasArchived: null };

  it("書いた形をそのまま読み戻せる", () => {
    const shapes = [
      UNKNOWN,
      { inuse: [true, false, true], archived: null, hasArchived: null },
      { inuse: [], archived: [], hasArchived: false },
      { inuse: [], archived: null, hasArchived: true },
      { inuse: [true], archived: [false, true], hasArchived: true },
    ];
    for (const shape of shapes) {
      expect(parseDeckListShape(formatDeckListShape(shape))).toEqual(shape);
    }
  });

  it("上限を超えた枚数は切り捨てる", () => {
    const value = formatDeckListShape({ ...UNKNOWN, inuse: Array(30).fill(true) });
    expect(parseDeckListShape(value).inuse).toHaveLength(DECK_LIST_SHAPE_LIMIT);
  });

  it("無い・壊れた・書き換えられた値は「分からない」にする", () => {
    for (const value of [undefined, null, "", "101", "+.e", "12.-", "1.e.0", "1".repeat(500) + ".-"]) {
      expect(parseDeckListShape(value)).toEqual(UNKNOWN);
    }
  });
});

describe("並び順", () => {
  it("知っている値だけ通し、ほかは既定(登録が新しい順)にする", () => {
    expect(parseDeckListSort("recent")).toBe("recent");
    expect(parseDeckListSort("matches")).toBe("matches");
    for (const value of ["", "name", "RECENT", " recent", null, undefined]) {
      expect(parseDeckListSort(value)).toBe("");
    }
  });

  it("選択肢は既定が先頭で、値が重ならない", () => {
    expect(DECK_LIST_SORT_OPTIONS[0].value).toBe("");
    expect(new Set(DECK_LIST_SORT_OPTIONS.map((option) => option.value)).size).toBe(DECK_LIST_SORT_OPTIONS.length);
    // どの選択肢も、通した値がそのまま戻る(シートで選んだ値が cookie を通って同じ並びになる)
    for (const option of DECK_LIST_SORT_OPTIONS) expect(parseDeckListSort(option.value)).toBe(option.value);
  });

  it("ボタンに出す短い名前", () => {
    expect(deckListSortShortLabel("")).toBe("登録順");
    expect(deckListSortShortLabel("recent")).toBe("最近使った順");
    expect(deckListSortShortLabel("matches")).toBe("対戦数順");
  });
});
