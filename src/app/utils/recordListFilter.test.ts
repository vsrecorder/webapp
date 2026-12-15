import { describe, expect, it } from "vitest";

import {
  EMPTY_RECORD_LIST_FILTER,
  RECORD_LIST_TAG_MAX_COUNT,
  countRecordListFilter,
  joinRecordListTagIds,
  recordListTagIds,
  isRecordListFilterEmpty,
  isValidRecordListKeyword,
  parseRecordListFilter,
  parseRecordListFilterFromSearchParams,
  recordListFilterKey,
  recordListFilterToSearchParams,
  splitRecordListKeywords,
  toUpstreamRecordFilterQuery,
} from "./recordListFilter";

const DECK = "01JHAKSVXZ4XW91TDQ8EDP1N8P";
const TAG = "01M11HEQG0XAGJ76V8SSGJ8E19";

const fromParams = (query: string) => {
  const params = new URLSearchParams(query);
  return parseRecordListFilter((key) => params.get(key));
};

describe("parseRecordListFilter", () => {
  it("正しい値をそのまま読む", () => {
    expect(fromParams(`month=2026-11&deck=${DECK}&tag=${TAG}&type=1&q=サーナイト`)).toEqual({
      month: "2026-11",
      year: "",
      env: "",
      season: "",
      mark: "",
      reg: "",
      decks: "",
      deck: DECK,
      tag: TAG,
      type: "1",
      q: "サーナイト",
      stats: "",
    });
  });

  it("形の合わない値は捨てる(手で書き換えられた URL でもページを壊さない)", () => {
    expect(fromParams("month=2026-13&deck=abc&tag=x&type=5&env=M7!")).toEqual(EMPTY_RECORD_LIST_FILTER);
    expect(fromParams("season=26")).toEqual(EMPTY_RECORD_LIST_FILTER);
    expect(fromParams("season=0000")).toEqual(EMPTY_RECORD_LIST_FILTER);
    expect(fromParams("mark=H・I・J")).toEqual(EMPTY_RECORD_LIST_FILTER);
    expect(fromParams("mark=ABCDEFGHIJ")).toEqual(EMPTY_RECORD_LIST_FILTER);
    expect(fromParams("reg=0")).toEqual(EMPTY_RECORD_LIST_FILTER);
    expect(fromParams("year=26")).toEqual(EMPTY_RECORD_LIST_FILTER);
    expect(fromParams("year=0000")).toEqual(EMPTY_RECORD_LIST_FILTER);
    expect(fromParams("reg=5")).toEqual(EMPTY_RECORD_LIST_FILTER);
    expect(fromParams("reg=HIJ")).toEqual(EMPTY_RECORD_LIST_FILTER);
    expect(fromParams("stats=all")).toEqual(EMPTY_RECORD_LIST_FILTER);
  });

  it("戦績の集計は集計対象・集計対象外のどちらかで、ほかの条件と一緒に指定できる", () => {
    expect(fromParams("stats=excluded&reg=1")).toMatchObject({ stats: "excluded", reg: "1" });
    expect(fromParams("stats=included")).toMatchObject({ stats: "included" });
    expect(countRecordListFilter({ ...EMPTY_RECORD_LIST_FILTER, stats: "excluded", reg: "1" })).toBe(2);
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, stats: "excluded" })).toMatchObject({
      stats_status: "excluded",
    });
  });

  it("タグはカンマ区切りで複数読む。形の合わない ID と重複は捨て、上限を超えたぶんは落とす", () => {
    const TAG2 = "01M11HEQG0XAGJ76V8SSGJ8E20";
    expect(fromParams(`tag=${TAG},x,${TAG2},${TAG}`).tag).toBe(`${TAG},${TAG2}`);
    expect(recordListTagIds(fromParams(`tag=${TAG},${TAG2}`))).toEqual([TAG, TAG2]);
    expect(recordListTagIds(EMPTY_RECORD_LIST_FILTER)).toEqual([]);

    const many = Array.from({ length: 12 }, (_, i) => `01M11HEQG0XAGJ76V8SSGJ8E${String(i).padStart(2, "0")}`);
    expect(recordListTagIds(fromParams(`tag=${many.join(",")}`))).toEqual(many.slice(0, RECORD_LIST_TAG_MAX_COUNT));
  });

  it("タグは1つずつ条件の数に数える(バーのチップの数と同じ)", () => {
    const TAG2 = "01M11HEQG0XAGJ76V8SSGJ8E20";
    expect(countRecordListFilter({ ...EMPTY_RECORD_LIST_FILTER, tag: joinRecordListTagIds([TAG, TAG2]), q: "ジム" })).toBe(3);
  });

  it("年月と対戦環境が両方あれば年月を採る", () => {
    expect(fromParams("month=2026-11&env=m7")).toMatchObject({ month: "2026-11", env: "" });
    expect(fromParams("env=m7")).toMatchObject({ month: "", env: "m7" });
  });

  it("年は年月の次に採り、対戦環境・シーズン・マークより先", () => {
    expect(fromParams("year=2026")).toMatchObject({ year: "2026", month: "" });
    expect(fromParams("month=2026-11&year=2025")).toMatchObject({ month: "2026-11", year: "" });
    expect(fromParams("year=2025&env=m7&season=2026&mark=HIJ")).toMatchObject({ year: "2025", env: "", season: "", mark: "" });
    expect(countRecordListFilter({ ...EMPTY_RECORD_LIST_FILTER, year: "2026", reg: "1" })).toBe(2);
  });

  it("期間は1つだけ。年月・対戦環境・シーズン・レギュレーションの順に先のものを採る", () => {
    expect(fromParams("season=2026")).toMatchObject({ month: "", env: "", season: "2026", mark: "" });
    expect(fromParams("mark=HIJ")).toMatchObject({ season: "", mark: "HIJ" });
    expect(fromParams("env=m7&season=2026&mark=HIJ")).toMatchObject({ env: "m7", season: "", mark: "" });
    expect(fromParams("season=2026&mark=HIJ")).toMatchObject({ season: "2026", mark: "" });
    expect(fromParams("month=2026-11&mark=HIJ")).toMatchObject({ month: "2026-11", mark: "" });
  });

  it("レギュレーションは期間とは別の条件(期間と一緒に指定できる)", () => {
    expect(fromParams("season=2026&reg=2")).toMatchObject({ season: "2026", reg: "2" });
    expect(countRecordListFilter({ ...EMPTY_RECORD_LIST_FILTER, season: "2026", reg: "2" })).toBe(2);
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, mark: "HIJ", reg: "3" })).toMatchObject({
      standard_regulation_id: "HIJ",
      regulation_id: "3",
    });
  });

  it("シーズン・レギュレーションマークも期間として1つに数える", () => {
    expect(countRecordListFilter({ ...EMPTY_RECORD_LIST_FILTER, season: "2026", q: "ジム" })).toBe(2);
    expect(countRecordListFilter({ ...EMPTY_RECORD_LIST_FILTER, mark: "HIJ" })).toBe(1);
  });

  it("キーワードは空白(全角を含む)を詰め、重複を除く", () => {
    expect(fromParams(`q=${encodeURIComponent("  サーナイト　幕張  サーナイト ")}`).q).toBe(
      "サーナイト 幕張",
    );
  });

  it("上限を超えるキーワードは捨てる", () => {
    expect(fromParams("q=a+b+c+d+e+f").q).toBe("");
    expect(fromParams(`q=${"あ".repeat(101)}`).q).toBe("");
    expect(fromParams("q=a+b+c+d+e").q).toBe("a b c d e");
  });

  it("ページの searchParams(配列のこともある)からも読める", () => {
    expect(parseRecordListFilterFromSearchParams({ month: ["2026-10", "2026-11"], q: "ジム" })).toMatchObject(
      { month: "2026-10", q: "ジム" },
    );
  });
});

describe("条件の書き出しと数え方", () => {
  const filter = { ...EMPTY_RECORD_LIST_FILTER, env: "m7", q: "幕張 サーナイト", type: "1" };

  it("空の条件は URL に書かない", () => {
    expect(recordListFilterToSearchParams(filter).toString()).toBe(
      "env=m7&type=1&q=%E5%B9%95%E5%BC%B5+%E3%82%B5%E3%83%BC%E3%83%8A%E3%82%A4%E3%83%88",
    );
    expect(recordListFilterKey(EMPTY_RECORD_LIST_FILTER)).toBe("");
    expect(isRecordListFilterEmpty(EMPTY_RECORD_LIST_FILTER)).toBe(true);
    expect(isRecordListFilterEmpty(filter)).toBe(false);
  });

  it("書き出したものを読み戻すと同じ条件になる", () => {
    const params = recordListFilterToSearchParams(filter);
    expect(parseRecordListFilter((key) => params.get(key))).toEqual(filter);
  });

  it("効いている条件を数える", () => {
    expect(countRecordListFilter(filter)).toBe(3);
    expect(countRecordListFilter(EMPTY_RECORD_LIST_FILTER)).toBe(0);
  });

  it("空白で語に分ける", () => {
    expect(splitRecordListKeywords(" a　b  a ")).toEqual(["a", "b"]);
  });
});

describe("使用デッキの状態", () => {
  it("利用中・アーカイブ済みだけを読み、デッキと一緒でも1つの条件に数える", () => {
    expect(fromParams("decks=archived").decks).toBe("archived");
    expect(fromParams("decks=all").decks).toBe("");
    expect(countRecordListFilter({ ...EMPTY_RECORD_LIST_FILTER, decks: "inuse" })).toBe(1);
    expect(countRecordListFilter({ ...EMPTY_RECORD_LIST_FILTER, decks: "inuse", deck: DECK })).toBe(1);
  });

  it("デッキを選んでいなければ deck_status で、選んでいればデッキだけで絞る", () => {
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, decks: "archived" })).toMatchObject({
      deck_status: "archived",
    });
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, decks: "archived", deck: DECK })).toMatchObject({
      deck_status: "",
    });
  });
});

describe("toUpstreamRecordFilterQuery", () => {
  it("年月はその月の初日〜末日にする(うるう年の2月も)", () => {
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, month: "2028-02" })).toMatchObject({
      from_date: "2028-02-01",
      to_date: "2028-02-29",
      environment_id: "",
    });
  });

  it("年はその年の 1/1〜12/31 にし、ほかの期間は渡さない", () => {
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, year: "2025", env: "m7", season: "2026", mark: "HIJ" })).toMatchObject({
      from_date: "2025-01-01",
      to_date: "2025-12-31",
      environment_id: "",
      season: "",
      standard_regulation_id: "",
    });
  });

  it("対戦環境は日付に直さず ID のまま渡す(範囲は上流が環境別の成績と同じに解決する)", () => {
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, env: "m7" })).toMatchObject({
      from_date: "",
      to_date: "",
      environment_id: "m7",
    });
  });

  it("シーズン・レギュレーションは ID のまま渡す(期間は上流が統計と同じに解決する)", () => {
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, season: "2026" })).toMatchObject({
      from_date: "",
      to_date: "",
      environment_id: "",
      season: "2026",
      standard_regulation_id: "",
    });
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, mark: "HIJ" })).toMatchObject({
      season: "",
      standard_regulation_id: "HIJ",
    });
  });

  it("期間が2つ入っていても上流へは先のものだけを渡す", () => {
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, env: "m7", season: "2026", mark: "HIJ" })).toMatchObject({
      environment_id: "m7",
      season: "",
      standard_regulation_id: "",
    });
  });

  it("キーワード・タグ・種別を上流のキーで渡す", () => {
    expect(toUpstreamRecordFilterQuery({ ...EMPTY_RECORD_LIST_FILTER, q: "幕張", tag: TAG, type: "2" })).toEqual({
      from_date: "",
      to_date: "",
      environment_id: "",
      season: "",
      standard_regulation_id: "",
      regulation_id: "",
      deck_status: "",
      keyword: "幕張",
      tag_id: TAG,
      official_type_id: "2",
      stats_status: "",
    });
  });
});

describe("上流と食い違う入力", () => {
  it("NEL(U+0085)は上流と同じく区切りにする。語数の上限も上流と同じに数える", () => {
    expect(splitRecordListKeywords("a\u0085b")).toEqual(["a", "b"]);
    expect(isValidRecordListKeyword("a\u0085b c d e f")).toBe(false);
  });

  it("U+FEFF は上流と同じく区切りにしない", () => {
    expect(splitRecordListKeywords("a\ufeffb")).toEqual(["a\ufeffb"]);
  });

  it("文字数はコードポイントで数える(サロゲートペアは1文字)", () => {
    expect(isValidRecordListKeyword("😀".repeat(100))).toBe(true);
    expect(isValidRecordListKeyword("😀".repeat(101))).toBe(false);
  });

  it("NUL を含むキーワードと 0 年の年月は捨てる", () => {
    const params = new URLSearchParams({ q: "a\u0000b", month: "0000-01" });
    expect(parseRecordListFilter((key) => params.get(key))).toEqual(EMPTY_RECORD_LIST_FILTER);
  });
});
