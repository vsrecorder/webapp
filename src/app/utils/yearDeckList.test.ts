import { describe, expect, it } from "vitest";

import { MatchSummaryType } from "@app/types/match";
import { RecordType } from "@app/types/record";
import { pickYearDeckCodeIds } from "@app/utils/yearDeckList";

function record(
  id: string,
  deckId: string,
  deckCodeId: string,
  overrides: Partial<RecordType["data"]> = {},
): RecordType {
  return {
    cursor: id,
    data: {
      id,
      deck_id: deckId,
      deck_code_id: deckCodeId,
      ignore_stats_flg: false,
      ...overrides,
    } as RecordType["data"],
  };
}

const summary = (total: number): MatchSummaryType => ({
  total,
  wins: total,
  losses: 0,
  draws: 0,
  has_group_match: false,
  has_bo3: false,
});

describe("pickYearDeckCodeIds", () => {
  it("デッキごとに、対戦数の合計がいちばん多いバージョンを選ぶ", () => {
    const picked = pickYearDeckCodeIds(
      [
        record("r1", "deck-a", "a-v2"),
        record("r2", "deck-a", "a-v1"),
        record("r3", "deck-a", "a-v1"),
        record("r4", "deck-b", "b-v1"),
      ],
      new Map([
        ["r1", summary(5)],
        ["r2", summary(3)],
        ["r3", summary(4)],
        ["r4", summary(1)],
      ]),
    );

    expect([...picked]).toEqual([
      ["deck-a", "a-v1"],
      ["deck-b", "b-v1"],
    ]);
  });

  it("同じ対戦数なら、新しい記録(先に並ぶほう)のバージョンを残す", () => {
    const picked = pickYearDeckCodeIds(
      [record("new", "deck-a", "a-v2"), record("old", "deck-a", "a-v1")],
      new Map([
        ["new", summary(3)],
        ["old", summary(3)],
      ]),
    );

    expect(picked.get("deck-a")).toBe("a-v2");
  });

  it("集計対象外の記録・対戦の無い記録・デッキやバージョンの無い記録は数えない", () => {
    const picked = pickYearDeckCodeIds(
      [
        record("ignored", "deck-a", "a-v2", { ignore_stats_flg: true }),
        record("empty", "deck-a", "a-v3"),
        record("no-summary", "deck-a", "a-v4"),
        record("no-code", "deck-a", ""),
        record("no-deck", "", "x"),
        record("counted", "deck-a", "a-v1"),
      ],
      new Map([
        ["ignored", summary(9)],
        ["empty", summary(0)],
        ["no-code", summary(9)],
        ["no-deck", summary(9)],
        ["counted", summary(1)],
      ]),
    );

    expect([...picked]).toEqual([["deck-a", "a-v1"]]);
  });

  it("記録が無ければ空", () => {
    expect(pickYearDeckCodeIds([], new Map()).size).toBe(0);
  });
});
