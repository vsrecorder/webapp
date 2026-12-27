import { describe, expect, it } from "vitest";

import { CityleagueTerm } from "@app/utils/cityleague";
import { adjacentKeys, adjacentTerms } from "@app/utils/cityleagueAdjacent";

describe("adjacentKeys", () => {
  const dates = ["2026-12-26", "2026-12-20", "2026-12-26", "2026-12-19", "2027-01-09"];

  it("順不同・重複ありの一覧から、1つ前と1つ次を返す", () => {
    expect(adjacentKeys(dates, "2026-12-20")).toEqual({
      older: "2026-12-19",
      newer: "2026-12-26",
    });
  });

  it("最初のページには前が、最新のページには次が無い", () => {
    expect(adjacentKeys(dates, "2026-12-19")).toEqual({ older: undefined, newer: "2026-12-20" });
    expect(adjacentKeys(dates, "2027-01-09")).toEqual({ older: "2026-12-26", newer: undefined });
  });

  it("開催月のキーでも同じ(年をまたぐ)", () => {
    expect(adjacentKeys(["2026-11", "2026-12", "2027-01"], "2026-12")).toEqual({
      older: "2026-11",
      newer: "2027-01",
    });
  });
});

describe("adjacentTerms", () => {
  const term = (id: string, from: string, to: string) =>
    ({
      id,
      title: id,
      from_date: `${from}T00:00:00+09:00`,
      to_date: `${to}T00:00:00+09:00`,
    }) as unknown as CityleagueTerm;

  // 上流の並びは新しい順とは限らない
  const seasons = [
    term("s3", "2027-01-23", "2027-03-07"),
    term("s1", "2026-10-03", "2026-11-15"),
    term("s2", "2026-12-05", "2027-01-17"),
    term("s0", "2026-06-01", "2026-07-15"),
  ];

  it("期間の始まりの順に、1つ前と1つ次を返す", () => {
    const dates = ["2026-06-06", "2026-10-03", "2026-12-26"];

    const { older, newer } = adjacentTerms(seasons, dates, "s1");
    expect(older?.id).toBe("s0");
    expect(newer?.id).toBe("s2");
  });

  it("結果が1件も無い期間(これから始まるシーズン)は飛ばす", () => {
    const dates = ["2026-10-03", "2026-12-26"];

    // s3 はまだ結果が無いので、s2 が最新。s0 も結果が無いので、s1 が最初
    expect(adjacentTerms(seasons, dates, "s2").newer).toBeUndefined();
    expect(adjacentTerms(seasons, dates, "s1").older).toBeUndefined();
  });

  it("一覧に無い ID なら何も返さない", () => {
    expect(adjacentTerms(seasons, ["2026-10-03"], "unknown")).toEqual({});
  });
});
