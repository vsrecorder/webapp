// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import {
  CITYLEAGUE_HUB_SKELETON_ROWS,
  cityleagueHubSkeletonHint,
  leadingCityleagueDays,
  rememberCityleagueHub,
  summarizeCityleagueHub,
} from "@app/utils/cityleagueHubSkeletonHint";

const on = (dateParam: string, count: number) => Array.from({ length: count }, () => ({ dateParam }));

describe("開催日ごとの大会数", () => {
  it("束ねる単位ごとに、新しい日から並べる。単位の分からない日は除く", () => {
    const refs = [...on("2026-11-30", 1), ...on("2026-12-01", 2), ...on("2026-12-02", 3)];

    const days = leadingCityleagueDays(refs, (date) =>
      date === "2026-11-30" ? undefined : date.slice(0, 7),
    );
    expect([...days]).toEqual([
      [
        "2026-12",
        [
          ["2026-12-02", 3],
          ["2026-12-01", 2],
        ],
      ],
    ]);
  });

  it("骨格に並べる行数に足りたら、そこで切る。合計は切る前の数", () => {
    const refs = [
      ...on("2026-12-03", 1),
      ...on("2026-12-02", CITYLEAGUE_HUB_SKELETON_ROWS),
      ...on("2026-12-01", 5),
    ];

    expect(summarizeCityleagueHub(refs)).toEqual({
      count: refs.length,
      days: [
        ["2026-12-03", 1],
        ["2026-12-02", CITYLEAGUE_HUB_SKELETON_ROWS],
      ],
    });
  });
});

describe("覚えたこと", () => {
  it("あとから分かったことを足し、分からない項目は残す", () => {
    rememberCityleagueHub("/a", { title: "大会", leagueDays: [1, 2] });
    rememberCityleagueHub("/a", { title: "大会", subtitle: "会期" });

    expect(cityleagueHubSkeletonHint("/a")).toEqual({
      title: "大会",
      subtitle: "会期",
      leagueDays: [1, 2],
    });
    expect(cityleagueHubSkeletonHint("/b")).toEqual({});
    expect(cityleagueHubSkeletonHint(null)).toEqual({});
  });
});
