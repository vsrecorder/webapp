import { describe, expect, it } from "vitest";

import { UserStatMonthlyType } from "@app/types/user_stat_history";
import { buildYearMonthly, shouldShowMonthlyCard } from "@app/utils/yearMonthly";

const row = (
  yearMonth: string,
  totalMatches: number,
  wins: number,
  losses: number,
): UserStatMonthlyType => ({
  year_month: yearMonth,
  total_matches: totalMatches,
  wins,
  losses,
  win_rate: wins + losses > 0 ? wins / (wins + losses) : 0,
});

describe("buildYearMonthly", () => {
  it("対戦のあった月だけの履歴を12か月に広げ、無い月は0戦にする", () => {
    const { rows, activeMonths } = buildYearMonthly("2026", [
      row("2026-02", 3, 2, 1),
      row("2026-07", 20, 12, 8),
    ]);

    expect(rows).toHaveLength(12);
    expect(rows.map((r) => r.totalMatches)).toEqual([0, 3, 0, 0, 0, 0, 20, 0, 0, 0, 0, 0]);
    expect(rows[6]).toMatchObject({ month: 7, wins: 12, losses: 8 });
    expect(activeMonths).toBe(2);
  });

  it("別の年の行は入れない", () => {
    const { rows, peak } = buildYearMonthly("2026", [row("2025-12", 30, 20, 10)]);
    expect(rows.every((r) => r.totalMatches === 0)).toBe(true);
    expect(peak).toBeNull();
  });

  it("いちばん対戦した月は対戦数で決め、同じ数なら早い月", () => {
    const { peak } = buildYearMonthly("2026", [
      row("2026-03", 10, 5, 5),
      row("2026-09", 10, 9, 1),
      row("2026-05", 4, 4, 0),
    ]);
    expect(peak?.month).toBe(3);
  });

  it("勝率がいちばん高い月は5戦以上の月から選ぶ(少ない対戦の100%を拾わない)", () => {
    const { bestRate } = buildYearMonthly("2026", [
      row("2026-02", 1, 1, 0),
      row("2026-07", 20, 12, 8),
      row("2026-09", 5, 4, 1),
    ]);
    expect(bestRate?.month).toBe(9);
  });

  it("5戦以上の月が無ければ、勝率がいちばん高い月は出さない", () => {
    const { bestRate, peak } = buildYearMonthly("2026", [row("2026-02", 4, 4, 0)]);
    expect(bestRate).toBeNull();
    expect(peak?.month).toBe(2);
  });

  it("同じ勝率なら対戦の多い月", () => {
    const { bestRate } = buildYearMonthly("2026", [
      row("2026-04", 6, 3, 3),
      row("2026-08", 10, 5, 5),
    ]);
    expect(bestRate?.month).toBe(8);
  });
});

describe("shouldShowMonthlyCard", () => {
  const months = (count: number) =>
    buildYearMonthly(
      "2026",
      Array.from({ length: count }, (_, i) => row(`2026-${String(i + 7).padStart(2, "0")}`, 5, 3, 2)),
    );

  it("対戦した月が3か月以上の年にだけ出す(棒が1〜2本のカードを出さない)", () => {
    expect(shouldShowMonthlyCard(months(3))).toBe(true);
    expect(shouldShowMonthlyCard(months(6))).toBe(true);
    expect(shouldShowMonthlyCard(months(2))).toBe(false);
    expect(shouldShowMonthlyCard(months(1))).toBe(false);
  });

  it("対戦が無い・取れなかったときは出さない", () => {
    expect(shouldShowMonthlyCard(months(0))).toBe(false);
    expect(shouldShowMonthlyCard(null)).toBe(false);
    expect(shouldShowMonthlyCard(undefined)).toBe(false);
  });
});
