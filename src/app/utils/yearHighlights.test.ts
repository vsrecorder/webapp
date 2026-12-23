import { describe, expect, it } from "vitest";

import { MatchSummaryType } from "@app/types/match";
import { RecordType } from "@app/types/record";
import { TagType } from "@app/types/tag";
import {
  memorableEventScore,
  pickEventCandidates,
  rankMemorableEvents,
  type ResolvedYearEvent,
} from "@app/utils/yearHighlights";

// 大会順位のプリセット(優勝から順)
const PLACEMENT_IDS = ["p-win", "p-2nd", "p-best4", "p-best8", "p-best16", "p-best32"];

const tag = (id: string, name: string): TagType =>
  ({ id, name, color: "#FFB900", text_color: "#461901", preset_flg: true }) as TagType;

function record(
  id: string,
  overrides: Partial<RecordType["data"]> = {},
): RecordType {
  return {
    cursor: id,
    data: {
      id,
      official_event_id: 100,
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

describe("pickEventCandidates", () => {
  it("集計対象外・対戦なし・イベントなしの記録は外す", () => {
    const records = [
      record("ok"),
      record("ignored", { ignore_stats_flg: true }),
      record("no-matches"),
      record("no-summary"),
      record("no-event", { official_event_id: 0 }),
    ];
    const summaries = new Map([
      ["ok", summary(2, 1)],
      ["ignored", summary(3, 0)],
      ["no-matches", summary(0, 0)],
      ["no-event", summary(3, 0)],
    ]);

    expect(pickEventCandidates(records, summaries, PLACEMENT_IDS).map((c) => c.recordId)).toEqual([
      "ok",
    ]);
  });

  it("開催日は JST の暦日にし、勝敗は対戦の集計から取る", () => {
    const [candidate] = pickEventCandidates(
      [record("a", { event_date: "2026-12-19T15:00:00Z", tonamel_event_id: "t1", official_event_id: 0 })],
      new Map([["a", summary(4, 2, 1)]]),
      PLACEMENT_IDS,
    );

    expect(candidate).toMatchObject({
      eventDate: "2026-12-20",
      eventType: "tonamel",
      wins: 4,
      losses: 2,
      draws: 1,
      total: 7,
      placementRank: null,
      placement: null,
    });
  });

  it("順位のタグが複数あれば、いちばん上の順位を使う(ほかのタグは無視する)", () => {
    const [candidate] = pickEventCandidates(
      [
        record("a", {
          tags: [tag("user-tag", "メモ"), tag("p-best8", "ベスト8"), tag("p-best4", "🥉 ベスト4")],
        }),
      ],
      new Map([["a", summary(3, 1)]]),
      PLACEMENT_IDS,
    );

    expect(candidate.placementRank).toBe(2);
    expect(candidate.placement?.name).toBe("🥉 ベスト4");
  });

  it("上限を超えるときは、順位のタグ・格の高い種別の記録を先に残し、あとは対戦数の多い順", () => {
    const records = [
      record("gym-many"),
      record("gym-few"),
      record("placed", { tags: [tag("p-best16", "ベスト16")] }),
      record("city"),
    ];
    const summaries = new Map([
      ["gym-many", summary(6, 2)],
      ["gym-few", summary(2, 1)],
      ["placed", summary(1, 1)],
      // 対戦数が少なくても、種別で渡された記録は候補に残る
      ["city", summary(0, 1)],
    ]);

    const picked = pickEventCandidates(records, summaries, PLACEMENT_IDS, {
      starRecordIds: new Set(["city"]),
      limit: 3,
    });

    expect(picked.map((c) => c.recordId)).toEqual(["placed", "city", "gym-many"]);
  });
});

describe("pickEventCandidates と公式結果の順位", () => {
  const official = new Map([
    [100, { rank: 3, name: "ベスト8", color: "#2B7FFF", text_color: "#FFFFFF" }],
  ]);

  it("タグが無くても、公式結果の順位を付ける", () => {
    const [candidate] = pickEventCandidates(
      [record("a")],
      new Map([["a", summary(4, 2)]]),
      PLACEMENT_IDS,
      { officialPlacements: official },
    );

    expect(candidate.placementRank).toBe(3);
    expect(candidate.placement).toEqual({ name: "ベスト8", color: "#2B7FFF", text_color: "#FFFFFF" });
  });

  it("タグと食い違うときは公式結果を使う", () => {
    const [candidate] = pickEventCandidates(
      [record("a", { tags: [tag("p-win", "🥇 優勝")] })],
      new Map([["a", summary(4, 2)]]),
      PLACEMENT_IDS,
      { officialPlacements: official },
    );

    expect(candidate.placementRank).toBe(3);
    expect(candidate.placement?.name).toBe("ベスト8");
  });

  it("公式イベントでない記録には、同じ番号でも当てない", () => {
    const [candidate] = pickEventCandidates(
      [record("a", { official_event_id: 0, tonamel_event_id: "t1" })],
      new Map([["a", summary(4, 2)]]),
      PLACEMENT_IDS,
      { officialPlacements: new Map([[0, { rank: 0, name: "🥇 優勝", color: "", text_color: "" }]]) },
    );

    expect(candidate.placementRank).toBeNull();
  });

  it("公式結果の順位が付いた記録は、上限を超えても候補に残る", () => {
    const picked = pickEventCandidates(
      [record("many", { official_event_id: 200 }), record("placed")],
      new Map([
        ["many", summary(7, 1)],
        ["placed", summary(1, 2)],
      ]),
      PLACEMENT_IDS,
      { officialPlacements: official, limit: 1 },
    );

    expect(picked.map((c) => c.recordId)).toEqual(["placed"]);
  });
});

// 記録ごとに別の大会にする(同じ大会にしたいテストは officialEventId を明示する)
let nextOfficialEventId = 1000;

const resolved = (
  overrides: Partial<ResolvedYearEvent> & Pick<ResolvedYearEvent, "recordId" | "kind">,
): ResolvedYearEvent => ({
  eventDate: "2026-07-19",
  eventType: "official",
  officialEventId: nextOfficialEventId++,
  tonamelEventId: "",
  unofficialEventId: "",
  wins: 0,
  losses: 0,
  draws: 0,
  total: 0,
  placementRank: null,
  placement: null,
  ...overrides,
});

describe("rankMemorableEvents", () => {
  it("大型大会の本戦 > シティリーグ > 優勝したジムバトル > ふつうのジムバトルの順に並ぶ", () => {
    const events = [
      resolved({ recordId: "gym", kind: "gym", wins: 3, losses: 0, total: 3 }),
      resolved({ recordId: "gym-win", kind: "gym", wins: 3, losses: 0, total: 3, placementRank: 0 }),
      resolved({ recordId: "city", kind: "city", wins: 4, losses: 2, total: 6 }),
      resolved({ recordId: "cl", kind: "championsleague", wins: 5, losses: 3, total: 8 }),
    ];

    expect(rankMemorableEvents(events, 4).map((e) => e.recordId)).toEqual([
      "cl",
      "city",
      "gym-win",
      "gym",
    ]);
    // 既定は3件
    expect(rankMemorableEvents(events)).toHaveLength(3);
  });

  it("同じ舞台なら、順位のタグ・勝ち数で決まる", () => {
    const best16 = resolved({ recordId: "best16", kind: "city", wins: 5, losses: 2, placementRank: 4 });
    const plain = resolved({ recordId: "plain", kind: "city", wins: 5, losses: 2 });
    const fewer = resolved({ recordId: "fewer", kind: "city", wins: 3, losses: 3 });

    expect(rankMemorableEvents([fewer, plain, best16]).map((e) => e.recordId)).toEqual([
      "best16",
      "plain",
      "fewer",
    ]);
    expect(memorableEventScore(best16)).toBeGreaterThan(memorableEventScore(plain));
  });

  it("同点なら新しい大会を前にする", () => {
    const older = resolved({ recordId: "older", kind: "gym", wins: 3, eventDate: "2026-03-01" });
    const newer = resolved({ recordId: "newer", kind: "gym", wins: 3, eventDate: "2026-11-01" });

    expect(rankMemorableEvents([older, newer]).map((e) => e.recordId)).toEqual(["newer", "older"]);
  });

  it("同じ大会の記録が2つあっても1枠にし、点の高いほうを残す", () => {
    const qualifier = resolved({ recordId: "qualifier", kind: "city", officialEventId: 7, wins: 5, losses: 1, placementRank: 3 });
    const finals = resolved({ recordId: "finals", kind: "city", officialEventId: 7, wins: 1, losses: 1, placementRank: 3 });
    const gym = resolved({ recordId: "gym", kind: "gym", wins: 3 });
    // 種類が違えば、ID の値が同じでも別の大会
    const tonamel = resolved({ recordId: "tonamel", kind: "tonamel", eventType: "tonamel", officialEventId: 0, tonamelEventId: "7", wins: 2 });

    expect(rankMemorableEvents([finals, gym, qualifier, tonamel]).map((e) => e.recordId)).toEqual([
      "qualifier",
      "gym",
      "tonamel",
    ]);
  });

  it("大型大会の付帯イベント(その他の公式イベント)には格の点を足さない", () => {
    const side = resolved({ recordId: "side", kind: "official_other", wins: 4, losses: 0 });
    const city = resolved({ recordId: "city", kind: "city", wins: 1, losses: 3 });

    expect(rankMemorableEvents([side, city])[0].recordId).toBe("city");
  });
});
