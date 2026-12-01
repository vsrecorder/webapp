import { describe, expect, it } from "vitest";

import { countByTier, filterDecks, sortDecks, type DeckFilter } from "@app/dev/kizuna/filterDecks";
import type { DevKizunaDeck } from "@app/dev/kizuna/types";

function deck(overrides: Partial<DevKizunaDeck>): DevKizunaDeck {
  return {
    userId: "u_a",
    deckId: "d_x",
    createdAt: "2026-09-01",
    archived: false,
    sprites: [],
    level: 0,
    metrics: [
      { key: "loyalty", value: 0, points: 0, max_points: 62 },
      { key: "narrative", value: 0, points: 0, max_points: 31 },
    ],
    matchCount: 0,
    wins: 0,
    eventDayCount: 0,
    deckCodeCount: 1,
    eveCodeCount: 0,
    matchMemoCount: 0,
    matchMemoLength: 0,
    stageCounts: {},
    topStage: null,
    ...overrides,
  };
}

const decks = [
  deck({ deckId: "d_1", level: 195, matchCount: 160, metrics: [{ key: "narrative", value: 0.5, points: 14, max_points: 31 }] }),
  deck({ deckId: "d_2", level: 60, matchCount: 12, archived: true }),
  deck({ deckId: "d_3", userId: "u_b", level: 49, matchCount: 5 }),
  deck({ deckId: "d_4", userId: "u_b", level: 0 }),
];

const all: DeckFilter = { tier: null, minMatches: 0, userId: null, includeArchived: true };

const ids = (list: DevKizunaDeck[]) => list.map((d) => d.deckId);

describe("filterDecks", () => {
  it.each<[string, Partial<DeckFilter>, string[]]>([
    ["絞り込まない", {}, ["d_1", "d_2", "d_3", "d_4"]],
    ["段階", { tier: "出会ったばかり" }, ["d_3", "d_4"]],
    ["対戦数", { minMatches: 9 }, ["d_1", "d_2"]],
    ["ユーザー", { userId: "u_b" }, ["d_3", "d_4"]],
    ["アーカイブを除く", { includeArchived: false }, ["d_1", "d_3", "d_4"]],
  ])("%s", (_, patch, want) => {
    expect(ids(filterDecks(decks, { ...all, ...patch }))).toEqual(want);
  });
});

describe("sortDecks", () => {
  it("きずなLv.の大きい順・小さい順", () => {
    expect(ids(sortDecks(decks, "level", false))).toEqual(["d_1", "d_2", "d_3", "d_4"]);
    expect(ids(sortDecks(decks, "level", true))).toEqual(["d_4", "d_3", "d_2", "d_1"]);
  });

  it("指標の点で並べる", () => {
    expect(ids(sortDecks(decks, "metric:narrative", false))[0]).toBe("d_1");
  });

  it("同じ値はユーザー・デッキのID順", () => {
    expect(ids(sortDecks(decks, "created", false))).toEqual(["d_1", "d_2", "d_3", "d_4"]);
  });

  it("登録日の分からないデッキは向きに関係なく末尾", () => {
    const withUnknown = [...decks, deck({ deckId: "d_0", userId: "u_0", createdAt: "" })];
    expect(ids(sortDecks(withUnknown, "created", true)).at(-1)).toBe("d_0");
    expect(ids(sortDecks(withUnknown, "created", false)).at(-1)).toBe("d_0");
  });

  it("元の配列は並べ替えない", () => {
    const copy = [...decks];
    sortDecks(decks, "level", true);
    expect(decks).toEqual(copy);
  });
});

describe("countByTier", () => {
  it("段階ごとの件数を高い段階から返す", () => {
    const counts = countByTier(decks);
    expect(counts[0].name).toBe("最高の相棒");
    expect(counts.find((c) => c.name === "出会ったばかり")?.count).toBe(2);
    expect(counts.find((c) => c.name === "深く信頼している")?.count).toBe(1);
    expect(counts.find((c) => c.name === "打ち解けてきた")?.count).toBe(1);
    expect(counts.reduce((sum, c) => sum + c.count, 0)).toBe(4);
  });
});
