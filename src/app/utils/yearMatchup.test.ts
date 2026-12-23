import { describe, expect, it } from "vitest";

import { OpponentDeckUsageItemType } from "@app/types/opponent_deck_usage_stat";
import { pickYearMatchups } from "@app/utils/yearMatchup";

const deck = (name: string, wins: number, losses: number): OpponentDeckUsageItemType => ({
  deck_info: name,
  count: wins + losses,
  usage_rate: 0,
  wins,
  losses,
  win_rate: wins + losses > 0 ? wins / (wins + losses) : 0,
  pokemon_sprites: [],
});

describe("pickYearMatchups", () => {
  it("いちばん勝てた相手と、いちばん苦戦した相手を返す", () => {
    const result = pickYearMatchups([
      deck("ドラパルト", 8, 2),
      deck("サーナイト", 2, 6),
      deck("リザードン", 3, 3),
    ]);

    expect(result?.best.deck_info).toBe("ドラパルト");
    expect(result?.worst.deck_info).toBe("サーナイト");
  });

  it("3戦に満たない相手は候補にしない(1戦1勝の100%を拾わない)", () => {
    const result = pickYearMatchups([
      deck("一度だけ勝った相手", 1, 0),
      deck("二度負けた相手", 0, 2),
      deck("ドラパルト", 5, 3),
      deck("サーナイト", 2, 4),
    ]);

    expect(result?.best.deck_info).toBe("ドラパルト");
    expect(result?.worst.deck_info).toBe("サーナイト");
  });

  it("対戦の少ない全勝・全敗より、対戦を重ねた相手を前に出す", () => {
    const result = pickYearMatchups([
      deck("3戦3勝", 3, 0),
      deck("20戦18勝", 18, 2),
      deck("3戦0勝", 0, 3),
      deck("20戦2勝", 2, 18),
    ]);

    expect(result?.best.deck_info).toBe("20戦18勝");
    expect(result?.worst.deck_info).toBe("20戦2勝");
  });

  it("同じ率なら、どちらの側も対戦の多い相手を出す", () => {
    const result = pickYearMatchups([
      deck("得意A", 4, 0),
      deck("得意B", 9, 1),
      deck("苦手A", 0, 4),
      deck("苦手B", 1, 9),
    ]);

    // (4+1)/(4+2) = (9+1)/(10+2) = 0.833…、(0+1)/(4+2) = (1+1)/(10+2) = 0.166…
    expect(result?.best.deck_info).toBe("得意B");
    expect(result?.worst.deck_info).toBe("苦手B");
  });

  it("デッキ名を記録していない相手は候補にしない", () => {
    expect(pickYearMatchups([deck("", 9, 0), deck("  ", 0, 9), deck("ドラパルト", 3, 3)])).toBeNull();
  });

  it("候補が1つ以下、または差が無ければ出さない", () => {
    expect(pickYearMatchups([])).toBeNull();
    expect(pickYearMatchups([deck("ドラパルト", 8, 2)])).toBeNull();
    expect(pickYearMatchups([deck("ドラパルト", 3, 3), deck("サーナイト", 3, 3)])).toBeNull();
  });

  it("全勝どうし・全敗どうしは、対戦数が違っても出さない(勝率 100% の相手を「苦戦した相手」にしない)", () => {
    expect(pickYearMatchups([deck("5戦5勝", 5, 0), deck("3戦3勝", 3, 0)])).toBeNull();
    expect(pickYearMatchups([deck("3戦0勝", 0, 3), deck("5戦0勝", 0, 5)])).toBeNull();
  });

  it("並べるための率では下でも、実際の勝率が上の相手は「苦戦した相手」にしない", () => {
    // 20戦18勝(90%)と3戦3勝(100%)だけ: 出すと「勝てた相手 90%・苦戦した相手 100%」になる
    expect(pickYearMatchups([deck("20戦18勝", 18, 2), deck("3戦3勝", 3, 0)])).toBeNull();
    // 20戦2勝(10%)と3戦0勝(0%)だけ: 出すと「勝てた相手 0%・苦戦した相手 10%」になる
    expect(pickYearMatchups([deck("3戦0勝", 0, 3), deck("20戦2勝", 2, 18)])).toBeNull();
  });

  it("引き分けは勝敗に数えない(引き分けだけ多い相手は候補にしない)", () => {
    const drawish: OpponentDeckUsageItemType = { ...deck("引き分けの多い相手", 1, 1), count: 6 };

    expect(pickYearMatchups([drawish, deck("ドラパルト", 8, 2), deck("サーナイト", 2, 6)])?.best.deck_info).toBe(
      "ドラパルト",
    );
    expect(pickYearMatchups([drawish, deck("ドラパルト", 8, 2)])).toBeNull();
  });
});
