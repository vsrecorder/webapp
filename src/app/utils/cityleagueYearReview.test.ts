import { describe, expect, it } from "vitest";

import {
  cityleagueYearReviewDefaultYear,
  cityleagueYearReviewLead,
  cityleagueYearReviewPath,
  monthDayText,
  monthsInRange,
  parseYearDeckSummary,
  parseYearParam,
  percentText,
  summarizeYearEvents,
  yearDeckRange,
  yearQuarters,
} from "@app/utils/cityleagueYearReview";

const event = (
  date: string,
  league_title: string,
  prefecture_id: number,
  prefecture_name: string,
  shop_id: number,
) => ({
  date: `${date}T00:00:00+09:00` as unknown as Date,
  league_title,
  prefecture_id,
  prefecture_name,
  shop_id,
});

describe("parseYearParam", () => {
  it("最初の年から今年(日本時間)までの 4 桁だけを受ける", () => {
    expect(parseYearParam("2026", "2026-12-28")).toBe(2026);
    expect(parseYearParam("2027", "2027-01-01")).toBe(2027);
  });

  it("分類の無い昔の年・まだ来ていない年・数字でない値は受けない", () => {
    expect(parseYearParam("2025", "2026-12-28")).toBeNull();
    expect(parseYearParam("2027", "2026-12-28")).toBeNull();
    expect(parseYearParam("abcd", "2026-12-28")).toBeNull();
    expect(parseYearParam("02026", "2026-12-28")).toBeNull();
    expect(parseYearParam("2026.5", "2026-12-28")).toBeNull();
  });
});

describe("cityleagueYearReviewDefaultYear", () => {
  it("ふだんは今年。1 月のあいだは前の年(年明けは大会がほとんど無い)", () => {
    expect(cityleagueYearReviewDefaultYear("2026-12-28")).toBe(2026);
    expect(cityleagueYearReviewDefaultYear("2027-01-31")).toBe(2026);
    expect(cityleagueYearReviewDefaultYear("2027-02-01")).toBe(2027);
  });

  it("最初の年より前には戻らない", () => {
    expect(cityleagueYearReviewDefaultYear("2026-01-10")).toBe(2026);
  });
});

describe("yearQuarters", () => {
  it("1 年を、上流の上限(186 日)に収まる 4 つに分ける", () => {
    const quarters = yearQuarters(2026);

    expect(quarters).toEqual([
      { from: "2026-01-01", to: "2026-03-31" },
      { from: "2026-04-01", to: "2026-06-30" },
      { from: "2026-07-01", to: "2026-09-30" },
      { from: "2026-10-01", to: "2026-12-31" },
    ]);
  });
});

describe("summarizeYearEvents", () => {
  const events = [
    event("2026-01-03", "オープン", 13, "東京都", 1),
    event("2026-01-10", "ジュニア", 13, "東京都", 1),
    event("2026-04-05", "オープン", 27, "大阪府", 2),
    event("2026-12-27", "シニア", 1, "北海道", 3),
    event("2026-12-27", "オープン", 27, "大阪府", 4),
    // ほかの年の大会は数えない
    event("2025-12-28", "オープン", 13, "東京都", 9),
    event("2027-01-09", "オープン", 13, "東京都", 9),
  ];

  const summary = summarizeYearEvents(2026, events);

  it("その年の大会だけを数え、最初と最後の開催日を出す", () => {
    expect(summary.total).toBe(5);
    expect(summary.firstDate).toBe("2026-01-03");
    expect(summary.lastDate).toBe("2026-12-27");
  });

  it("リーグごとに数える(並びはオープン・ジュニア・シニア)", () => {
    expect(summary.leagues).toEqual([
      { title: "オープン", count: 3 },
      { title: "ジュニア", count: 1 },
      { title: "シニア", count: 1 },
    ]);
  });

  it("月は 1 月〜12 月をすべて並べ、大会の無い月は 0", () => {
    expect(summary.months).toHaveLength(12);
    expect(summary.months[0]).toEqual({ monthKey: "2026-01", month: 1, count: 2 });
    expect(summary.months[5]).toEqual({ monthKey: "2026-06", month: 6, count: 0 });
    expect(summary.months[11]).toEqual({ monthKey: "2026-12", month: 12, count: 2 });
  });

  it("都道府県は大会数の多い順、同数は番号順。店舗は重複を除いて数える", () => {
    expect(summary.prefectures).toEqual([
      { id: 13, name: "東京都", count: 2 },
      { id: 27, name: "大阪府", count: 2 },
      { id: 1, name: "北海道", count: 1 },
    ]);
    expect(summary.shops).toBe(4);
  });

  it("大会が無い年は 0 件で、開催日は空", () => {
    const empty = summarizeYearEvents(2030, events);

    expect(empty.total).toBe(0);
    expect(empty.firstDate).toBe("");
    expect(empty.prefectures).toEqual([]);
  });
});

describe("yearDeckRange", () => {
  it("分類が始まった年は、始まった日から年末まで", () => {
    expect(yearDeckRange(2026)).toEqual({ from: "2026-09-26", to: "2026-12-31" });
  });

  it("それ以降の年は 1 年ぶん、それより前の年は無い", () => {
    expect(yearDeckRange(2027)).toEqual({ from: "2027-01-01", to: "2027-12-31" });
    expect(yearDeckRange(2025)).toBeNull();
  });
});

describe("monthsInRange", () => {
  it("期間に掛かる月を、期間の端で切って並べる", () => {
    expect(monthsInRange({ from: "2026-09-26", to: "2026-12-31" })).toEqual([
      { monthKey: "2026-09", month: 9, from: "2026-09-26", to: "2026-09-30" },
      { monthKey: "2026-10", month: 10, from: "2026-10-01", to: "2026-10-31" },
      { monthKey: "2026-11", month: 11, from: "2026-11-01", to: "2026-11-30" },
      { monthKey: "2026-12", month: 12, from: "2026-12-01", to: "2026-12-31" },
    ]);
  });

  it("2 月の末日はうるう年で変わる", () => {
    expect(monthsInRange({ from: "2028-02-01", to: "2028-02-29" })[0].to).toBe("2028-02-29");
    expect(monthsInRange({ from: "2027-02-01", to: "2027-03-31" })[0].to).toBe("2027-02-28");
  });
});

describe("parseYearDeckSummary", () => {
  const body = {
    total: 12667,
    events: 802,
    rangeDays: { first: "2026-09-26", last: "2026-12-27" },
    archetypes: [
      {
        id: "mega-lucario-ex",
        name: "メガルカリオex",
        wins: 50,
        decks: 771,
        spriteUrls: ["https://example.com/images/pokemon-sprites/448_mega.png"],
      },
      {
        id: "dragapult-ex",
        name: "ドラパルトex",
        wins: 271,
        decks: 3461,
        spriteUrls: ["https://example.com/images/pokemon-sprites/887.png"],
      },
      // 優勝の同数は、入賞の多いほうが上
      { id: "b", name: "い", wins: 50, decks: 900, spriteUrls: [] },
      // 形の違う行は読み飛ばす
      { id: 1, name: "壊れた行" },
      null,
    ],
  };

  it("大会数・入賞デッキ数・期間と、優勝の多い順のデッキを取り出す", () => {
    const summary = parseYearDeckSummary(body)!;

    expect(summary.events).toBe(802);
    expect(summary.decks).toBe(12667);
    expect(summary.firstDate).toBe("2026-09-26");
    expect(summary.lastDate).toBe("2026-12-27");
    expect(summary.rows.map((row) => row.id)).toEqual(["dragapult-ex", "b", "mega-lucario-ex"]);
    expect(summary.rows[0]).toEqual({
      id: "dragapult-ex",
      name: "ドラパルトex",
      sprites: ["0887"],
      wins: 271,
      decks: 3461,
    });
    expect(summary.rows[2].sprites).toEqual(["0448_mega"]);
  });

  it("形の違う応答・大会が 1 つも無い応答は null", () => {
    expect(parseYearDeckSummary(null)).toBeNull();
    expect(parseYearDeckSummary({ error: "env に指定した環境が見つかりません" })).toBeNull();
    expect(parseYearDeckSummary({ ...body, events: 0 })).toBeNull();
  });
});

describe("percentText / monthDayText / path", () => {
  it("割合は小数 1 桁。分母が 0 なら空", () => {
    expect(percentText(271, 802)).toBe("33.8%");
    expect(percentText(1, 0)).toBe("");
  });

  it("日付は月日だけ", () => {
    expect(monthDayText("2026-12-27")).toBe("12月27日");
    expect(monthDayText("2026-09-06")).toBe("9月6日");
  });

  it("ページのパス", () => {
    expect(cityleagueYearReviewPath(2026)).toBe("/cityleague_results/years/2026");
  });
});

describe("cityleagueYearReviewLead", () => {
  const events = summarizeYearEvents(2026, [
    event("2026-01-03", "オープン", 13, "東京都", 1),
    event("2026-12-27", "オープン", 27, "大阪府", 2),
  ]);
  const deck = parseYearDeckSummary({
    total: 100,
    events: 40,
    rangeDays: { first: "2026-09-26", last: "2026-12-27" },
    archetypes: [{ id: "dragapult-ex", name: "ドラパルトex", wins: 10, decks: 30 }],
  });

  it("大会数の文と、最多優勝のデッキの文", () => {
    expect(cityleagueYearReviewLead(2026, events, deck)).toEqual([
      "2026年に結果が掲載されたシティリーグは、全国2都道府県で2大会です（12月27日開催分まで）。",
      "デッキの分類がある9月26日以降のオープンリーグ40大会では、ドラパルトexが10回（25.0%）で最多優勝でした。",
    ]);
  });

  it("デッキの集計が無いときは、大会数の文だけ", () => {
    expect(cityleagueYearReviewLead(2026, events, null)).toHaveLength(1);
  });
});
