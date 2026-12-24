// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import {
  cityleagueDateSkeletonHint,
  packCityleagueDates,
  rememberCityleagueDate,
  rememberCityleagueDateLink,
  unpackCityleagueDate,
} from "@app/utils/cityleagueDateSkeletonHint";

const REFS = [
  { dateParam: "2026-12-20", leagueType: 1, shopName: "A", prefecture: "千葉県" },
  { dateParam: "2026-12-20", leagueType: 1, shopName: "B" },
  // 会場は、同じ日・同じリーグの先頭2件にだけ付いてくる
  { dateParam: "2026-12-20", leagueType: 1 },
  { dateParam: "2026-12-20", leagueType: 2, shopName: "D" },
  { dateParam: "2026-12-20", leagueType: 3, shopName: "E" },
  // ジュニアとシニアだけの日は、先頭のタブがシニアになる
  { dateParam: "2026-12-19", leagueType: 2, shopName: "F" },
  { dateParam: "2026-12-19", leagueType: 3, shopName: "G" },
];

describe("開催日ページの骨格の手がかり", () => {
  it("タブの並びの大会数と、先頭のタブの先頭2件を引き継ぐ", () => {
    const packed = packCityleagueDates(REFS, (dateParam) =>
      dateParam === "2026-12-20" ? { title: "シーズン2", environment: "ハドウシーカー" } : {},
    );

    expect(unpackCityleagueDate(packed, "2026-12-20")).toEqual({
      counts: [
        { leagueTitle: "オープン", count: 3 },
        { leagueTitle: "シニア", count: 1 },
        { leagueTitle: "ジュニア", count: 1 },
      ],
      leads: [
        {
          title: "シーズン2",
          shopName: "A",
          prefecture: "千葉県",
          environment: "ハドウシーカー",
        },
        { title: "シーズン2", shopName: "B", environment: "ハドウシーカー" },
      ],
    });
    expect(unpackCityleagueDate(packed, "2026-12-19")).toEqual({
      counts: [
        { leagueTitle: "シニア", count: 1 },
        { leagueTitle: "ジュニア", count: 1 },
      ],
      leads: [{ shopName: "G" }],
    });
    expect(unpackCityleagueDate(packed, "2026-12-18")).toBeUndefined();
  });

  // core-apiserver と webapp を前後して反映したとき
  it("会場を返さない API に当たったら、大会数だけを引き継ぐ", () => {
    const packed = packCityleagueDates([{ dateParam: "2026-12-20", leagueType: 1 }]);

    expect(unpackCityleagueDate(packed, "2026-12-20")).toEqual({
      counts: [{ leagueTitle: "オープン", count: 1 }],
      leads: [{}],
    });
  });

  it("開催日ページへのリンクのときだけ覚える", () => {
    const packed = packCityleagueDates(REFS);

    rememberCityleagueDateLink("/cityleague_results/months/2026-12", packed);
    rememberCityleagueDateLink("/cityleague_results/dates", packed);
    rememberCityleagueDateLink(undefined, packed);
    expect(cityleagueDateSkeletonHint("2026-12-20")).toBeUndefined();

    rememberCityleagueDateLink("/cityleague_results/dates/2026-12-20", packed);
    expect(cityleagueDateSkeletonHint("2026-12-20")?.leads[0].shopName).toBe("A");
    expect(cityleagueDateSkeletonHint("2026-12-19")).toBeUndefined();
  });

  it("大会数が1件も分からない日は、覚えない", () => {
    rememberCityleagueDate("2026-12-01", { counts: [], leads: [] });
    expect(cityleagueDateSkeletonHint("2026-12-01")).toBeUndefined();
  });
});
