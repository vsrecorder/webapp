import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addYears,
  currentYear,
  isFeaturedReportYear,
  isValidReportYear,
  monthsOfYear,
  selectableReportYears,
  yearLabel,
} from "@app/utils/year";

describe("年の表記と計算", () => {
  it("ラベル・前後の年・12か月", () => {
    expect(yearLabel("2026")).toBe("2026年");
    expect(addYears("2026", 1)).toBe("2027");
    expect(addYears("2026", -1)).toBe("2025");
    expect(monthsOfYear("2026")).toHaveLength(12);
    expect(monthsOfYear("2026")[0]).toBe("2026-01");
    expect(monthsOfYear("2026")[11]).toBe("2026-12");
  });
});

describe("今年と、URL に受ける年", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("年の境目は JST で決める(UTC ではまだ前の年の時刻でも、JST の年を返す)", () => {
    // 2026-12-31 15:30 UTC = 2027-01-01 00:30 JST
    vi.setSystemTime(new Date("2026-12-31T15:30:00Z"));
    expect(currentYear()).toBe("2027");
  });

  it("4桁の、今年までの年だけを受ける", () => {
    vi.setSystemTime(new Date("2026-12-23T03:00:00Z"));
    expect(isValidReportYear("2026")).toBe(true);
    expect(isValidReportYear("2025")).toBe(true);
    // 来年はまだ無い
    expect(isValidReportYear("2027")).toBe(false);
    // 形の違う値・遠い過去
    for (const value of ["", "26", "2026-12", "20261", "abcd", "1999", "0000"]) {
      expect(isValidReportYear(value), value).toBe(false);
    }
  });
});

describe("入口の一覧に出す年", () => {
  it("今年は12月になってから出す", () => {
    expect(selectableReportYears("2026-02-14", "2026-11-30")).toEqual([]);
    expect(selectableReportYears("2026-02-14", "2026-12-01")).toEqual(["2026"]);
  });

  it("終わった年は、最初の記録の年まで新しい順に出す(上限あり)", () => {
    expect(selectableReportYears("2025-06-01", "2027-03-10")).toEqual(["2026", "2025"]);
    expect(selectableReportYears("2023-06-01", "2027-12-10")).toEqual(["2027", "2026"]);
    expect(selectableReportYears("2023-06-01", "2027-12-10", 3)).toEqual([
      "2027",
      "2026",
      "2025",
    ]);
    // 最初の記録より前の年は出さない
    expect(selectableReportYears("2026-10-01", "2027-02-01")).toEqual(["2026"]);
  });

  it("記録が1件も無ければ出さない", () => {
    expect(selectableReportYears(null, "2026-12-23")).toEqual([]);
  });
});

describe("いちばん上に大きく出す時期", () => {
  it("その年の12月と翌年の1月だけ", () => {
    expect(isFeaturedReportYear("2026", "2026-11-30")).toBe(false);
    expect(isFeaturedReportYear("2026", "2026-12-01")).toBe(true);
    expect(isFeaturedReportYear("2026", "2027-01-31")).toBe(true);
    expect(isFeaturedReportYear("2026", "2027-02-01")).toBe(false);
    // 翌年の12月は、翌年のレポートの番
    expect(isFeaturedReportYear("2026", "2027-12-01")).toBe(false);
  });
});
