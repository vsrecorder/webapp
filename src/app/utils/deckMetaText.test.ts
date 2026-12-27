import { describe, expect, it } from "vitest";

import {
  DECK_META_DESCRIPTION,
  deckMetaRankingDescription,
  deckMetaRankingTitle,
  deckMetaTopDecks,
} from "@app/utils/deckMetaText";

import { WeeklyDeckUsageItemType, WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";

function deck(
  fingerprint: string,
  usageRate: number,
  names: (string | undefined)[],
): WeeklyDeckUsageItemType {
  return {
    fingerprint,
    count: 10,
    usage_rate: usageRate,
    wins: 5,
    losses: 5,
    win_rate: 0.5,
    pokemon_sprites: names.map((name, i) => ({
      id: `${fingerprint}-${i}`,
      ...(name ? { name } : {}),
    })) as WeeklyDeckUsageItemType["pokemon_sprites"],
  };
}

function stat(decks: WeeklyDeckUsageItemType[], totalVotes = 1234): WeeklyDeckUsageStatType {
  return {
    week: "2026-12-14",
    week_start: "2026-12-14",
    week_end: "2026-12-20",
    grouping: "first_sprite",
    total_votes: totalVotes,
    contributor_count: 80,
    decks,
  };
}

describe("deckMetaRankingTitle", () => {
  it("探す人の語(ポケカ・環境・ランキング)と週が入る", () => {
    expect(deckMetaRankingTitle("2026-12-14")).toBe(
      "ポケカ環境のデッキ使用率ランキング（12/14〜12/20の週）",
    );
  });
});

describe("deckMetaTopDecks", () => {
  it("上から3件の順位・呼び名・使用率を返す", () => {
    const top = deckMetaTopDecks(
      stat([
        deck("a", 0.123, ["ドラパルト"]),
        deck("b", 0.098, ["ガブリアス"]),
        deck("c", 0.081, ["メガルカリオ"]),
        deck("d", 0.07, ["ゾロアーク"]),
      ]),
    );

    expect(top).toEqual([
      { rank: 1, name: "ドラパルト", usageRate: 0.123 },
      { rank: 2, name: "ガブリアス", usageRate: 0.098 },
      { rank: 3, name: "メガルカリオ", usageRate: 0.081 },
    ]);
  });

  it("組み合わせ別の行は、ポケモン名を「・」でつなぐ", () => {
    const top = deckMetaTopDecks(stat([deck("a", 0.1, ["ドラパルト", "ヨノワール"])]));

    expect(top[0].name).toBe("ドラパルト・ヨノワール");
  });

  it("「その他」(指紋が空)は順位に数えず、文にも出さない", () => {
    const top = deckMetaTopDecks(
      stat([deck("", 0.3, []), deck("a", 0.1, ["ドラパルト"])]),
    );

    expect(top).toEqual([{ rank: 1, name: "ドラパルト", usageRate: 0.1 }]);
  });

  it("名前の分からない行は飛ばし、順位は画面の並びのままにする", () => {
    const top = deckMetaTopDecks(
      stat([
        deck("a", 0.2, [undefined]),
        deck("b", 0.1, ["ガブリアス"]),
        deck("c", 0.05, ["ドラパルト", undefined]),
        deck("d", 0.04, ["ゾロアーク"]),
      ]),
    );

    expect(top.map(({ rank, name }) => `${rank}:${name}`)).toEqual(["2:ガブリアス", "4:ゾロアーク"]);
  });
});

describe("deckMetaRankingDescription", () => {
  it("週・上位のデッキと使用率・集計の件数が入る", () => {
    const description = deckMetaRankingDescription(
      "2026-12-14",
      stat([
        deck("a", 0.1234, ["ドラパルト"]),
        deck("b", 0.098, ["ガブリアス"]),
        deck("c", 0.081, ["メガルカリオ"]),
      ]),
    );

    expect(description).toBe(
      "12/14〜12/20の週のポケカ（ポケモンカード）対戦環境のデッキ使用率ランキングです。1位 ドラパルト（12.3%）、2位 ガブリアス（9.8%）、3位 メガルカリオ（8.1%）。バトレコの対戦記録のべ1,234件から集計した、デッキごとの使用率と勝率を掲載しています（β機能）。",
    );
  });

  it("集計を取れなかったとき・行が無いときは固定の文にする", () => {
    expect(deckMetaRankingDescription("2026-12-14", null)).toBe(DECK_META_DESCRIPTION);
    expect(deckMetaRankingDescription("2026-12-14", stat([]))).toBe(DECK_META_DESCRIPTION);
    expect(deckMetaRankingDescription("2026-12-14", stat([deck("", 1, [])]))).toBe(
      DECK_META_DESCRIPTION,
    );
  });
});
