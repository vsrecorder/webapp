import { describe, expect, it } from "vitest";

import {
  DeckListFilter,
  EMPTY_DECK_LIST_FILTER,
  countDeckListFilter,
  deckListFilterKey,
  deckListFilterToSearchParams,
  deckListUsageLabel,
  isDeckListFilterEmpty,
  parseDeckListFilter,
  parseDeckListFilterFromSearchParams,
  toUpstreamDeckFilterQuery,
  upstreamDeckFilterQueryString,
} from "@app/utils/deckListFilter";

const TAG_A = "01KTAG00000000000000000001";
const TAG_B = "01KTAG00000000000000000002";

const parse = (query: string) => {
  const params = new URLSearchParams(query);
  return parseDeckListFilter((key) => params.get(key));
};
const filter = (patch: Partial<DeckListFilter>): DeckListFilter => ({ ...EMPTY_DECK_LIST_FILTER, ...patch });

describe("parseDeckListFilter", () => {
  it("何も無ければ条件なし", () => {
    expect(parse("")).toEqual(EMPTY_DECK_LIST_FILTER);
    expect(isDeckListFilterEmpty(parse("utm_source=x"))).toBe(true);
  });

  it("記録での使用・期間・タグ・キーワードを読む", () => {
    expect(parse(`usage=unused&month=2026-11&tag=${TAG_A},${TAG_B}&q=${encodeURIComponent("サーナイト  ex")}`)).toEqual(
      filter({ usage: "unused", month: "2026-11", tag: `${TAG_A},${TAG_B}`, q: "サーナイト ex" }),
    );
  });

  it("知らない usage は捨てる", () => {
    expect(parse("usage=sometimes").usage).toBe("");
  });

  it("期間だけがあれば「使った」として読む(期間は記録での使用の一部)", () => {
    expect(parse("year=2026")).toEqual(filter({ usage: "used", year: "2026" }));
    expect(parse("env=m3").usage).toBe("used");
    // 知らない usage でも、期間があれば「使った」
    expect(parse("usage=x&season=2027")).toEqual(filter({ usage: "used", season: "2027" }));
  });

  it("期間が複数あれば、月・年・対戦環境・シーズン・レギュレーションマークの順に先のものだけを採る", () => {
    expect(parse("usage=used&mark=HIJ&season=2027&env=m3&year=2026&month=2026-11")).toEqual(
      filter({ usage: "used", month: "2026-11" }),
    );
    expect(parse("usage=used&mark=HIJ&season=2027")).toEqual(filter({ usage: "used", season: "2027" }));
  });

  it("形の合わない値は黙って捨てる(ページごと失敗させない)", () => {
    expect(parse("usage=used&month=2026-13&tag=abc&q=a%20b%20c%20d%20e%20f")).toEqual(filter({ usage: "used" }));
    // 期間の形が合わなければ、期間だけの指定は条件なしになる
    expect(parse("month=2026-13")).toEqual(EMPTY_DECK_LIST_FILTER);
  });

  it("タグは重複と形の合わない ID を落とす", () => {
    expect(parse(`tag=${TAG_A},x,${TAG_A},${TAG_B}`).tag).toBe(`${TAG_A},${TAG_B}`);
  });

  it("ページの searchParams(値が配列のこともある)から読む", () => {
    expect(parseDeckListFilterFromSearchParams({ usage: ["unused", "used"], q: "ボム", other: "1" })).toEqual(
      filter({ usage: "unused", q: "ボム" }),
    );
  });
});

describe("URL への書き出し", () => {
  it("空の条件は書かず、決まった順に書く(同じ条件なら同じ文字列)", () => {
    const value = filter({ q: "ボム", tag: TAG_A, usage: "used", year: "2026" });
    expect(deckListFilterToSearchParams(value).toString()).toBe(
      `usage=used&year=2026&tag=${TAG_A}&q=${encodeURIComponent("ボム")}`,
    );
    expect(deckListFilterKey(EMPTY_DECK_LIST_FILTER)).toBe("");
  });

  it("書き出したものを読み直すと同じ条件に戻る", () => {
    const value = filter({ usage: "unused", env: "m3", tag: `${TAG_B},${TAG_A}`, q: "サーナイト ex" });
    expect(parse(deckListFilterKey(value))).toEqual(value);
  });
});

describe("countDeckListFilter", () => {
  it("記録での使用は期間を含めて1つ、タグは1つずつ数える(バーのチップの数と同じ)", () => {
    expect(countDeckListFilter(EMPTY_DECK_LIST_FILTER)).toBe(0);
    expect(countDeckListFilter(filter({ usage: "used", month: "2026-11" }))).toBe(1);
    expect(countDeckListFilter(filter({ usage: "used", tag: `${TAG_A},${TAG_B}`, q: "ボム" }))).toBe(4);
  });
});

describe("上流へのクエリ", () => {
  it("年月・年は日付の範囲に、対戦環境などは ID のまま渡す", () => {
    expect(toUpstreamDeckFilterQuery(filter({ usage: "used", month: "2026-11" }))).toMatchObject({
      usage_status: "used",
      from_date: "2026-11-01",
      to_date: "2026-11-30",
    });
    expect(toUpstreamDeckFilterQuery(filter({ usage: "unused", env: "m3" }))).toMatchObject({
      usage_status: "unused",
      environment_id: "m3",
      from_date: "",
    });
  });

  it("空の値は URL に書かない。条件なしなら何も付かない", () => {
    expect(upstreamDeckFilterQueryString(EMPTY_DECK_LIST_FILTER)).toBe("");
    expect(upstreamDeckFilterQueryString(filter({ tag: `${TAG_A},${TAG_B}`, q: "ボム ex" }))).toBe(
      `tag_id=${encodeURIComponent(`${TAG_A},${TAG_B}`)}&keyword=${encodeURIComponent("ボム ex").replace("%20", "+")}`,
    );
  });

  it("記録での使用が無ければ、期間は渡さない(期間だけでは絞れない)", () => {
    expect(upstreamDeckFilterQueryString({ ...EMPTY_DECK_LIST_FILTER, year: "2026" })).toBe("");
  });
});

describe("deckListUsageLabel", () => {
  it("期間ごと1つにまとめる", () => {
    expect(deckListUsageLabel(EMPTY_DECK_LIST_FILTER)).toBe("");
    expect(deckListUsageLabel(filter({ usage: "used" }))).toBe("記録で使った");
    expect(deckListUsageLabel(filter({ usage: "unused" }))).toBe("記録で使っていない");
    expect(deckListUsageLabel(filter({ usage: "used", month: "2026-11" }))).toBe("2026年11月に使った");
    expect(deckListUsageLabel(filter({ usage: "unused", year: "2026" }))).toBe("2026年に使っていない");
    expect(deckListUsageLabel(filter({ usage: "used", season: "2027" }))).toBe("シーズン2027に使った");
  });

  it("対戦環境・レギュレーションマークは渡された名前で出す。無ければ仮の表示", () => {
    expect(deckListUsageLabel(filter({ usage: "used", env: "m3" }), { env: "ムニキスゼロ" })).toBe(
      "『ムニキスゼロ』で使った",
    );
    expect(deckListUsageLabel(filter({ usage: "unused", mark: "HIJ" }), { mark: "H・I・J" })).toBe(
      "『H・I・J』で使っていない",
    );
    expect(deckListUsageLabel(filter({ usage: "used", env: "m3" }))).toBe("対戦環境(m3)で使った");
    expect(deckListUsageLabel(filter({ usage: "used", mark: "HIJ" }))).toBe("レギュレーションマーク(HIJ)で使った");
  });
});
