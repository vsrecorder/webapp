import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CityleagueResultType } from "@app/types/cityleague_result";
import { DeckSummaryType } from "@app/types/deckcard";
import { OfficialEventType } from "@app/types/official_event";
import {
  getCityleagueResultByOfficialEventId,
  getOfficialEventById,
} from "@app/utils/cityleague";
import { getRecentDeckArchetypes } from "@app/utils/cityleagueAwaitingServer";
import {
  arrivedDeckNames,
  getCityleagueResultHint,
  settleDeckSummaries,
  watchDeckSummaries,
} from "@app/utils/cityleagueResultServer";
import { getDeckArchetypesByEvent } from "@app/utils/deckArchetypeServer";
import { getDeckSummary } from "@app/utils/deckSummaryServer";

// テストでは描画の外なので、React の cache を「1回目の値を覚える」だけのものに差し替える
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T>(fn: () => T) => {
    let value: T | undefined;
    return () => (value ??= fn());
  },
}));

vi.mock("@app/utils/cityleague", () => ({
  getOfficialEventById: vi.fn(),
  getCityleagueResultByOfficialEventId: vi.fn(),
}));
vi.mock("@app/utils/cityleagueAwaitingServer", () => ({ getRecentDeckArchetypes: vi.fn() }));
vi.mock("@app/utils/deckArchetypeServer", () => ({ getDeckArchetypesByEvent: vi.fn() }));
vi.mock("@app/utils/deckSummaryServer", () => ({ getDeckSummary: vi.fn() }));

const event = (id: number) =>
  ({
    id,
    title: "シティリーグ2027 シーズン2",
    shop_name: "テストの店",
    league_title: "シニア",
    prefecture_name: "東京都",
    environment_title: "ハドウシーカー",
    date: new Date("2026-11-22T00:00:00+09:00"),
  }) as unknown as OfficialEventType;

const result = (id: number, scheduleId: string, codes: string[]) =>
  ({
    official_event_id: id,
    cityleague_schedule_id: scheduleId,
    date: new Date("2026-11-22T00:00:00+09:00"),
    results: codes.map((deck_code, index) => ({
      rank: index + 1,
      player_name: `選手${index + 1}`,
      deck_code,
    })),
  }) as unknown as CityleagueResultType;

const summary = (code: string, ...mainPokemon: string[]) =>
  ({ code, total: 60, mainPokemon, aceSpec: null, groups: [] }) as DeckSummaryType;

const archetype = (deckCode: string, archetypeName: string) => ({
  deckCode,
  archetypeName,
  variantName: null,
  label: archetypeName,
  sprites: [],
});

// いつまでも届かないカード内訳(キャッシュに無く、deckcard-api が引きに行っている)
const never = new Promise<DeckSummaryType | null>(() => {});

// 波かっこを外すとモックが戻り値になり、vitest が後片付けの関数として呼んでしまう
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getDeckArchetypesByEvent).mockResolvedValue({});
});

describe("getCityleagueResultHint", () => {
  it("大会と入賞の全員を返し、すぐ届いたカード内訳のぶんだけ呼び名を入れる", async () => {
    vi.mocked(getOfficialEventById).mockResolvedValue(event(1));
    vi.mocked(getCityleagueResultByOfficialEventId).mockResolvedValue(
      result(1, "2023s1", ["a", "b", "", "c"]),
    );
    vi.mocked(getDeckSummary).mockImplementation(async (code) => {
      if (code === "a") return summary("a", "ルギアVSTAR", "アーケオス");
      // 取れなかった内訳は「呼び名が無い」と決まる(本文でも名前は出ない)
      if (code === "b") return null;
      return never;
    });

    const hint = await getCityleagueResultHint(1, 30);

    expect(hint?.event?.shop_name).toBe("テストの店");
    expect(hint?.results).toHaveLength(4);
    // まだ届いていない c は載せない(骨格は代わりの長さの棒で描く)
    expect(hint?.deckNames).toEqual({ a: "ルギアVSTAR・アーケオス", b: "" });
    // 分類の付かないシーズンでは、分類を引きに行かない
    expect(getDeckArchetypesByEvent).not.toHaveBeenCalled();
    // デッキコードの無い入賞は引かない
    expect(getDeckSummary).toHaveBeenCalledTimes(3);
  });

  it("分類のあるデッキは、カード内訳が届いていなくても、届いていても分類名で呼ぶ", async () => {
    vi.mocked(getOfficialEventById).mockResolvedValue(event(2));
    vi.mocked(getCityleagueResultByOfficialEventId).mockResolvedValue(
      result(2, "2027s2", ["a", "b", "c"]),
    );
    vi.mocked(getRecentDeckArchetypes).mockResolvedValue(null);
    vi.mocked(getDeckArchetypesByEvent).mockResolvedValue({
      a: archetype("a", "ドラパルトex"),
      b: archetype("b", "サーナイトex"),
    });
    vi.mocked(getDeckSummary).mockImplementation(async (code) => {
      if (code === "a") return never;
      return summary(code, "主なポケモン");
    });

    const hint = await getCityleagueResultHint(2, 30);

    expect(hint?.deckNames).toEqual({ a: "ドラパルトex", b: "サーナイトex", c: "主なポケモン" });
  });

  it("カード内訳が上限までに揃えば、分類の無いデッキの呼び名がすべて入る", async () => {
    vi.mocked(getOfficialEventById).mockResolvedValue(event(4));
    vi.mocked(getCityleagueResultByOfficialEventId).mockResolvedValue(
      result(4, "2023s1", ["a", "b"]),
    );
    // キャッシュに無く、deckcard-api が少しかけて答える
    vi.mocked(getDeckSummary).mockImplementation(
      (code) => new Promise((resolve) => setTimeout(() => resolve(summary(code, `主${code}`)), 20)),
    );

    // 上限が短ければ、届く前に切り上げる(大会と入賞は渡す)
    const short = await getCityleagueResultHint(4, 5);
    expect(short?.results).toHaveLength(2);
    expect(short?.deckNames).toEqual({});

    // 上限が長ければ、揃った時点で返す(上限いっぱいまでは待たない)
    const startedAt = Date.now();
    const long = await getCityleagueResultHint(4, 2000);
    expect(long?.deckNames).toEqual({ a: "主a", b: "主b" });
    expect(Date.now() - startedAt).toBeLessThan(1000);
  });

  it("結果の無い大会・番号でない ID では何も返さない", async () => {
    vi.mocked(getOfficialEventById).mockResolvedValue(event(3));
    vi.mocked(getCityleagueResultByOfficialEventId).mockResolvedValue(null);

    expect(await getCityleagueResultHint(3, 30)).toBeUndefined();
    expect(await getCityleagueResultHint(Number("abc"), 30)).toBeUndefined();
    expect(getDeckSummary).not.toHaveBeenCalled();
  });
});

describe("getCityleagueResultHint(結果がまだ載っていない大会)", () => {
  // 開催前のシティリーグ(本番の応答の形)
  const scheduled = (id: number) =>
    ({
      ...event(id),
      type_id: 2,
      address: "東京都千代田区1-2-3",
      capacity: 64,
      regulation_title: "スタンダード",
      standard_regulation_marks: "H・I・J",
      date: "2027-01-09T00:00:00+09:00",
      started_at: "2027-01-09T10:00:00+09:00",
    }) as unknown as OfficialEventType;

  afterEach(() => {
    vi.useRealTimers();
  });

  it("開催前のシティリーグでは、開催情報の手がかりを返す(入賞やデッキ名は持たない)", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-28T12:00:00+09:00"), toFake: ["Date"] });
    vi.mocked(getOfficialEventById).mockResolvedValue(scheduled(20));
    vi.mocked(getCityleagueResultByOfficialEventId).mockResolvedValue(null);

    const hint = await getCityleagueResultHint(20, 30);

    expect(hint?.upcoming).toMatchObject({
      id: 20,
      status: "scheduled",
      dateParam: "2027-01-09",
      startTime: "10:00",
      capacity: 64,
    });
    expect(hint?.event?.shop_name).toBe("テストの店");
    expect(hint?.results).toBeUndefined();
    expect(getDeckSummary).not.toHaveBeenCalled();
  });

  it("開催日から日が経っても結果が無い大会・シティリーグでない大会では、何も返さない", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-17T12:00:00+09:00"), toFake: ["Date"] });
    vi.mocked(getOfficialEventById).mockResolvedValue(scheduled(21));
    vi.mocked(getCityleagueResultByOfficialEventId).mockResolvedValue(null);
    expect(await getCityleagueResultHint(21, 30)).toBeUndefined();

    vi.setSystemTime(new Date("2026-12-28T12:00:00+09:00"));
    vi.mocked(getOfficialEventById).mockResolvedValue({ ...scheduled(22), type_id: 1 });
    expect(await getCityleagueResultHint(22, 30)).toBeUndefined();
  });

  it("結果は届いたが分類待ちで出していない大会では、「結果待ち」の開催情報を返す", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-09T20:00:00+09:00"), toFake: ["Date"] });
    vi.mocked(getOfficialEventById).mockResolvedValue(scheduled(23));
    vi.mocked(getCityleagueResultByOfficialEventId).mockResolvedValue({
      ...result(23, "2027s2", ["a"]),
      date: new Date("2027-01-09T00:00:00+09:00"),
    });
    vi.mocked(getDeckArchetypesByEvent).mockResolvedValue({});
    vi.mocked(getDeckSummary).mockResolvedValue(summary("a", "ミライドンex"));
    vi.mocked(getRecentDeckArchetypes).mockResolvedValue({
      today: "2027-01-09",
      checked: [23],
      awaiting: [23],
      decks: {},
      events: [],
    });

    const hint = await getCityleagueResultHint(23, 30);

    expect(hint?.upcoming?.status).toBe("held");
    expect(hint?.results).toBeUndefined();
  });
});

describe("watchDeckSummaries", () => {
  it("同じ描画の中では1回だけ引き、届いたぶんを同じ1枚にためる", async () => {
    vi.mocked(getDeckSummary).mockImplementation(async (code) =>
      code === "a" ? summary("a", "ミライドンex") : never,
    );
    const cityleagueResult = result(10, "2023s1", ["a", "b", "a"]);

    const first = watchDeckSummaries(10, cityleagueResult);
    const second = watchDeckSummaries(10, cityleagueResult);
    await Promise.resolve();
    await Promise.resolve();

    expect(second).toBe(first);
    // 同じデッキコードは1回にまとめる
    expect(getDeckSummary).toHaveBeenCalledTimes(2);
    expect(arrivedDeckNames(first)).toEqual({ a: "ミライドンex" });
    // 別の大会とは混ざらない
    expect(watchDeckSummaries(11, result(11, "2023s1", []))).not.toBe(first);
  });
});

describe("settleDeckSummaries(骨格を出す前に、カード内訳が揃うのを待つ)", () => {
  it("揃えばその時点で進み、呼び名がすべて決まっている", async () => {
    vi.mocked(getDeckSummary).mockImplementation(
      (code) => new Promise((resolve) => setTimeout(() => resolve(summary(code, `主${code}`)), 20)),
    );
    const board = watchDeckSummaries(20, result(20, "2023s1", ["a", "b"]));
    // 待つ前は、まだ何も届いていない(ここで骨格を出すと、呼び名が欠ける)
    expect(arrivedDeckNames(board)).toEqual({});

    const startedAt = Date.now();
    expect(await settleDeckSummaries(board, AbortSignal.timeout(2000))).toBe(true);

    expect(arrivedDeckNames(board)).toEqual({ a: "主a", b: "主b" });
    expect(Date.now() - startedAt).toBeLessThan(1000);
  });

  it("上限までに揃わなければ、届いたぶんで進む", async () => {
    vi.mocked(getDeckSummary).mockImplementation(async (code) =>
      code === "a" ? summary("a", "ミライドンex") : never,
    );
    const board = watchDeckSummaries(21, result(21, "2023s1", ["a", "b"]));

    expect(await settleDeckSummaries(board, AbortSignal.timeout(20))).toBe(false);

    expect(arrivedDeckNames(board)).toEqual({ a: "ミライドンex" });
  });

  it("取れなかった内訳があっても、答えが出そろえば揃ったことにする(呼び名が無いと決まる)", async () => {
    vi.mocked(getDeckSummary).mockImplementation(async (code) => {
      if (code === "b") throw new Error("deckcard-api が落ちている");
      return summary(code, "ミライドンex");
    });
    const board = watchDeckSummaries(22, result(22, "2023s1", ["a", "b", ""]));

    expect(await settleDeckSummaries(board, AbortSignal.timeout(2000))).toBe(true);
    expect(arrivedDeckNames(board)).toEqual({ a: "ミライドンex", b: "" });
  });
});
