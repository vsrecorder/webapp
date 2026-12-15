import { describe, expect, it } from "vitest";

import { EnvironmentType } from "@app/types/environment";
import { UserStatType } from "@app/types/user_stat";
import type { EventStampRow } from "@app/utils/eventStamps";
import {
  buildRecapAllPostText,
  buildRecapPostText,
  buildShareAllDescription,
  pickShareAllKinds,
  SHARE_ALL_MAX_IMAGES,
  type RecapPostContext,
} from "@app/utils/recapPostText";

const environment = {
  id: "m6",
  title: "アビスアイ",
  from_date: "2026-09-16T00:00:00+09:00",
  to_date: "2026-11-30T00:00:00+09:00",
} as unknown as EnvironmentType;

const stat: UserStatType = {
  user_id: "u1",
  year_month: "",
  environment_id: "m6",
  season: "",
  regulation_id: "",
  total_records: 30,
  official_event_count: 21,
  tonamel_event_count: 3,
  unofficial_event_count: 2,
  total_matches: 90,
  wins: 50,
  losses: 40,
  win_rate: 50 / 90,
};

const eventStamps: EventStampRow[] = [
  { kind: "city", label: "シティリーグ", count: 2, star: true, iconUrl: null },
  { kind: "gym", label: "ジムバトル", count: 19, star: false, iconUrl: null },
  { kind: "tonamel", label: "Tonamel", count: 3, star: false, iconUrl: null },
  { kind: "unofficial", label: "自由形式", count: 2, star: false, iconUrl: null },
];

const ctx: RecapPostContext = {
  period: { kind: "environment", environment },
  stat,
  eventStamps,
};

describe("大会スタンプのポスト文", () => {
  it("合計と、カードと同じ格の順の内訳を書く(★はカードと同じ種類にだけ付ける)", () => {
    expect(buildRecapPostText("events", ctx)).toBe(
      [
        "『アビスアイ』環境で出場した大会は26回",
        "",
        "★シティリーグ 2回",
        "ジムバトル 19回",
        "Tonamel 3回",
        "自由形式 2回",
        "",
        "#バトレコ",
      ].join("\n"),
    );
  });

  it("月別では「〜に出場した」と書く", () => {
    expect(
      buildRecapPostText("events", {
        ...ctx,
        period: { kind: "month", yearMonth: "2026-08" },
      }).split("\n")[0],
    ).toBe("2026年8月に出場した大会は26回");
  });

  it("スタンプが無ければ全体のふりかえりの文にする(画像と食い違う文を出さない)", () => {
    expect(buildRecapPostText("events", { ...ctx, eventStamps: undefined })).toBe(
      buildRecapPostText("summary", ctx),
    );
  });

  it("まとめてシェアの文には、大会スタンプを載せるときだけ合計を1行で添える", () => {
    expect(buildRecapAllPostText(ctx, ["summary", "events"])).toContain(
      "出場した大会は26回",
    );
    expect(
      buildRecapAllPostText(ctx, ["summary", "deck", "opponent", "outro"]),
    ).not.toContain("出場した大会");
  });
});

describe("まとめてシェアを4枚に絞る", () => {
  it("4枚以内ならすべて載せる", () => {
    expect(pickShareAllKinds(["summary", "deck", "opponent", "outro"])).toEqual([
      "summary",
      "deck",
      "opponent",
      "outro",
    ]);
  });

  it("環境別(5枚)は締めを外す", () => {
    expect(pickShareAllKinds(["summary", "deck", "opponent", "events", "outro"])).toEqual(
      ["summary", "deck", "opponent", "events"],
    );
  });

  it("月別(6枚)は締めと連続記録を外し、並びは画面の順のまま", () => {
    const picked = pickShareAllKinds([
      "summary",
      "deck",
      "opponent",
      "events",
      "streak",
      "outro",
    ]);
    expect(picked).toEqual(["summary", "deck", "opponent", "events"]);
    expect(picked).toHaveLength(SHARE_ALL_MAX_IMAGES);
  });

  it("欠けているページがあれば、そのぶん後ろのページを載せる", () => {
    // 相手のデッキと大会スタンプが無い月(デッキ未登録・大会なし)
    expect(pickShareAllKinds(["summary", "deck", "streak", "outro"])).toEqual([
      "summary",
      "deck",
      "streak",
      "outro",
    ]);
  });

  it("載せないページの文はポスト文にも書かない(画像と食い違わせない)", () => {
    const withStreak: RecapPostContext = {
      ...ctx,
      period: { kind: "month", yearMonth: "2026-08" },
      streak: { current_weeks: 5, longest_weeks: 8 } as RecapPostContext["streak"],
    };
    const kinds = pickShareAllKinds([
      "summary",
      "deck",
      "opponent",
      "events",
      "streak",
      "outro",
    ]);

    expect(buildRecapAllPostText(withStreak, kinds)).not.toContain("週連続");
    expect(buildRecapAllPostText(withStreak, ["summary", "streak", "outro"])).toContain(
      "5週連続で記録中",
    );
  });

  it("説明文は、絞ったときだけ外したページとその出し方を書く", () => {
    expect(
      buildShareAllDescription(
        ["summary", "deck", "outro"],
        ["summary", "deck", "outro"],
      ),
    ).toBe("3枚すべてを画像にして、ポスト文と一緒にシェアできます。");
    expect(
      buildShareAllDescription(
        ["summary", "deck", "opponent", "events", "streak", "outro"],
        ["summary", "deck", "opponent", "events"],
      ),
    ).toBe(
      "4枚を画像にして、ポスト文と一緒にシェアできます。X に載せられる画像は4枚までなので、" +
        "連続記録・締めのページは含めていません（1枚ずつのシェアから出せます）。",
    );
  });
});
