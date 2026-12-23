import { describe, expect, it } from "vitest";

import { UserStatHighlightsType } from "@app/types/user_stat_highlights";
import { monthDayLabel, winStreakRangeLabel, yearWinStreak } from "@app/utils/yearWinStreak";

const highlights = (count: number | null): UserStatHighlightsType => ({
  user_id: "u1",
  year: "2026",
  longest_win_streak:
    count === null ? null : { count, from_date: "2026-09-01", to_date: "2026-09-20" },
  busiest_day: { date: "2026-07-19", total_matches: 12, wins: 8, losses: 4 },
});

describe("yearWinStreak", () => {
  it("3連勝以上のときだけ出す", () => {
    expect(yearWinStreak(highlights(3))?.streak.count).toBe(3);
    expect(yearWinStreak(highlights(2))).toBeNull();
    expect(yearWinStreak(highlights(null))).toBeNull();
  });

  it("取れなかったとき(上流が古い)は出さない", () => {
    expect(yearWinStreak(null)).toBeNull();
    expect(yearWinStreak(undefined)).toBeNull();
  });

  it("いちばん対戦した日を添える", () => {
    expect(yearWinStreak(highlights(8))?.busiestDay).toEqual({
      date: "2026-07-19",
      total_matches: 12,
      wins: 8,
      losses: 4,
    });
    expect(yearWinStreak({ ...highlights(8), busiest_day: null })?.busiestDay).toBeNull();
  });
});

describe("日付の表記", () => {
  it("月日は0を詰めない", () => {
    expect(monthDayLabel("2026-07-09")).toBe("7月9日");
    expect(monthDayLabel("2026-12-31")).toBe("12月31日");
    expect(monthDayLabel("")).toBe("");
  });

  it("連勝の期間は、1日で終わっていればその日だけ、またいでいれば範囲で書く", () => {
    expect(winStreakRangeLabel({ from_date: "2026-09-01", to_date: "2026-09-20" })).toBe(
      "9月1日〜9月20日",
    );
    expect(winStreakRangeLabel({ from_date: "2026-07-19", to_date: "2026-07-19" })).toBe("7月19日");
  });
});
