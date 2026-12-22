import { describe, expect, it } from "vitest";

import { MatchSummaryType } from "@app/types/match";
import { RecordType } from "@app/types/record";
import { TagType } from "@app/types/tag";
import {
  buildYearTrophies,
  cityleagueRankToPlacement,
  PLACEMENT_FALLBACK_STYLES,
  placementStyle,
} from "@app/utils/yearTrophies";

const tag = (id: string, name: string, color = "#FFB900", textColor = "#461901"): TagType =>
  ({ id, name, color, text_color: textColor, preset_flg: true }) as TagType;

// 大会順位のプリセット(優勝から順)
const PRESETS: TagType[] = [
  tag("p-win", "🥇 優勝"),
  tag("p-2nd", "🥈 準優勝", "#D4D4D8", "#27272A"),
  tag("p-best4", "🥉 ベスト4"),
  tag("p-best8", "ベスト8"),
  tag("p-best16", "ベスト16"),
  tag("p-best32", "ベスト32"),
];

function record(id: string, overrides: Partial<RecordType["data"]> = {}): RecordType {
  return {
    cursor: id,
    data: {
      id,
      official_event_id: 0,
      tonamel_event_id: "",
      unofficial_event_id: "",
      ignore_stats_flg: false,
      event_date: "2026-07-19T00:00:00+09:00",
      tags: [],
      ...overrides,
    } as RecordType["data"],
  };
}

const summary = (wins: number, losses: number, draws = 0): MatchSummaryType => ({
  total: wins + losses + draws,
  wins,
  losses,
  draws,
  has_group_match: false,
  has_bo3: false,
});

describe("cityleagueRankToPlacement", () => {
  it("公式結果の順位(帯の先頭の順位)を、プリセットの位置に直す", () => {
    expect([1, 2, 3, 5, 9, 17].map(cityleagueRankToPlacement)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("帯の途中の値も同じ帯に入れ、33位以下や不正な値は入賞に数えない", () => {
    expect([4, 8, 16, 32].map(cityleagueRankToPlacement)).toEqual([2, 3, 4, 5]);
    expect([33, 0, -1, 1.5, Number.NaN].map(cityleagueRankToPlacement)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});

describe("placementStyle", () => {
  it("プリセットが引けていればその名前と配色、無ければ控えを使う", () => {
    expect(placementStyle(1, PRESETS)).toEqual({ name: "🥈 準優勝", color: "#D4D4D8", text_color: "#27272A" });
    expect(placementStyle(0, null)).toEqual(PLACEMENT_FALLBACK_STYLES[0]);
    expect(placementStyle(9, null)).toBeNull();
  });
});

describe("buildYearTrophies", () => {
  it("順位のタグを順位ごとに数え、上の順位から並べる", () => {
    const trophies = buildYearTrophies(
      [
        record("a", { official_event_id: 1, tags: [PRESETS[4]] }),
        record("b", { official_event_id: 2, tags: [PRESETS[0]] }),
        record("c", { tonamel_event_id: "t1", tags: [PRESETS[0], tag("mine", "メモ")] }),
        record("d", { official_event_id: 3 }),
      ],
      new Map(),
      PRESETS,
      [],
    );

    expect(trophies).toEqual({
      placements: [
        { rank: 0, name: "🥇 優勝", color: "#FFB900", text_color: "#461901", count: 2 },
        { rank: 4, name: "ベスト16", color: "#FFB900", text_color: "#461901", count: 1 },
      ],
      total: 3,
      perfect_events: 0,
      official_cityleague: 0,
    });
  });

  it("同じ大会の記録が2つあっても1回と数え、上の順位を使う", () => {
    const trophies = buildYearTrophies(
      [
        record("a", { official_event_id: 1, tags: [PRESETS[3]] }),
        record("b", { official_event_id: 1, tags: [PRESETS[2]] }),
      ],
      new Map(),
      PRESETS,
      [],
    );

    expect(trophies?.total).toBe(1);
    expect(trophies?.placements[0]).toMatchObject({ rank: 2, count: 1 });
  });

  it("公式結果は、記録の無い大会も数え、同じ大会のタグは公式の順位で上書きする", () => {
    const trophies = buildYearTrophies(
      // 記録では「優勝」と付けたが、公式結果はベスト8
      [record("a", { official_event_id: 10, tags: [PRESETS[0]] })],
      new Map(),
      PRESETS,
      [
        { officialEventId: 10, rank: 3 },
        // 記録していないシティリーグ
        { officialEventId: 20, rank: 4 },
      ],
    );

    expect(trophies?.placements.map((p) => [p.rank, p.count])).toEqual([
      [3, 1],
      [4, 1],
    ]);
    expect(trophies?.total).toBe(2);
    expect(trophies?.official_cityleague).toBe(2);
  });

  it("全勝は、3戦以上を全部勝った記録だけ数える", () => {
    const trophies = buildYearTrophies(
      [
        record("3-0", { official_event_id: 1 }),
        record("2-0", { official_event_id: 2 }),
        record("4-1", { official_event_id: 3 }),
        record("3-0-1", { tonamel_event_id: "t1" }),
        record("5-0", { unofficial_event_id: "u1" }),
        // フレンド対戦(イベントを持たない記録)は大会ではないので数えない
        record("friend", { friend_id: "f1" }),
      ],
      new Map([
        ["friend", summary(6, 0)],
        ["3-0", summary(3, 0)],
        ["2-0", summary(2, 0)],
        ["4-1", summary(4, 1)],
        // 引き分けがあれば全勝ではない
        ["3-0-1", summary(3, 0, 1)],
        ["5-0", summary(5, 0)],
      ]),
      PRESETS,
      [],
    );

    expect(trophies).toEqual({
      placements: [],
      total: 0,
      perfect_events: 2,
      official_cityleague: 0,
    });
  });

  it("集計対象外にした記録は、入賞にも全勝にも数えない", () => {
    expect(
      buildYearTrophies(
        [record("a", { official_event_id: 1, ignore_stats_flg: true, tags: [PRESETS[0]] })],
        new Map([["a", summary(5, 0)]]),
        PRESETS,
        [],
      ),
    ).toBeNull();
  });

  it("プリセットが引けなくても、公式結果は控えの名前と配色で数える", () => {
    const trophies = buildYearTrophies(
      [record("a", { official_event_id: 1, tags: [PRESETS[0]] })],
      new Map(),
      null,
      [{ officialEventId: 20, rank: 0 }],
    );

    // タグの入賞はどれが順位のタグか分からないので数えない
    expect(trophies?.placements).toEqual([{ rank: 0, ...PLACEMENT_FALLBACK_STYLES[0], count: 1 }]);
  });

  it("入賞も全勝も無ければ null", () => {
    expect(buildYearTrophies([record("a")], new Map([["a", summary(2, 2)]]), PRESETS, [])).toBeNull();
  });
});
