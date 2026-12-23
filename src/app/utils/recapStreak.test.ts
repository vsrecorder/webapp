import { describe, expect, it } from "vitest";

import { EnvironmentType } from "@app/types/environment";
import { recapStreakVariant } from "@app/utils/recapStreak";

const year = { kind: "year", year: "2026" } as const;
const month = { kind: "month", yearMonth: "2026-08" } as const;
const week = { kind: "week", week: "2026-12-14" } as const;
const environment = { kind: "environment", environment: { id: "m6" } as EnvironmentType } as const;

// 年のレポートを見ている日(その年の12月)
const DECEMBER = "2026-12-23";

describe("recapStreakVariant", () => {
  it("週・月は、いま続いている人にだけ現在の週数を出す", () => {
    expect(recapStreakVariant(month, { current_weeks: 5, longest_weeks: 8 })).toBe("current");
    expect(recapStreakVariant(week, { current_weeks: 1, longest_weeks: 1 })).toBe("current");
    // 途切れている人には出さない(最長が長くても)
    expect(recapStreakVariant(month, { current_weeks: 0, longest_weeks: 12 })).toBeNull();
  });

  it("環境別では出さない", () => {
    expect(recapStreakVariant(environment, { current_weeks: 5, longest_weeks: 8 })).toBeNull();
  });

  it("年は、途切れていても最長の週数を出す", () => {
    expect(recapStreakVariant(year, { current_weeks: 0, longest_weeks: 12 }, DECEMBER)).toBe("longest");
    // 続いていても最長に届いていなければ、最長を主役にする
    expect(recapStreakVariant(year, { current_weeks: 3, longest_weeks: 12 }, DECEMBER)).toBe("longest");
  });

  it("年でも、いまの連続が最長に並んでいれば「更新中」の見せ方にする", () => {
    expect(recapStreakVariant(year, { current_weeks: 12, longest_weeks: 12 }, DECEMBER)).toBe("current");
    expect(recapStreakVariant(year, { current_weeks: 1, longest_weeks: 1 }, DECEMBER)).toBe("current");
  });

  it("年でも、最長が1週で途切れている人には出さない", () => {
    expect(recapStreakVariant(year, { current_weeks: 0, longest_weeks: 1 }, DECEMBER)).toBeNull();
    expect(recapStreakVariant(year, { current_weeks: 0, longest_weeks: 0 }, DECEMBER)).toBeNull();
  });

  it("年は、その年の12月と翌年の1月にだけ出す(終わって久しい年に、いまの週数を混ぜない)", () => {
    const streak = { current_weeks: 12, longest_weeks: 12 };

    expect(recapStreakVariant(year, streak, "2026-12-01")).toBe("current");
    expect(recapStreakVariant(year, streak, "2027-01-31")).toBe("current");
    expect(recapStreakVariant(year, streak, "2027-02-01")).toBeNull();
    expect(recapStreakVariant(year, { current_weeks: 0, longest_weeks: 12 }, "2027-06-15")).toBeNull();
    // 週・月は日付に関わらず、いまの週数を出す
    expect(recapStreakVariant(month, streak, "2027-06-15")).toBe("current");
  });

  it("連続記録が取れなかったときは出さない", () => {
    expect(recapStreakVariant(year, null, DECEMBER)).toBeNull();
    expect(recapStreakVariant(month, undefined)).toBeNull();
  });
});
