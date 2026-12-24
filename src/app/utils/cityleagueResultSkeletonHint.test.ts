// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { CityleagueResultType } from "@app/types/cityleague_result";
import {
  cityleagueResultEventIdOfPath,
  cityleagueResultSkeletonHint,
  prefetchCityleagueResultHint,
  rememberCityleagueEvent,
  rememberCityleagueResult,
  rememberCityleagueResultHint,
} from "@app/utils/cityleagueResultSkeletonHint";

const event = {
  title: "シティリーグ2027 シーズン2",
  shop_name: "テストの店",
  dateText: "2026年11月22日(日)",
  league_title: "オープン",
  prefecture_name: "東京都",
  environment_title: "ハドウシーカー",
};

const entry = (rank: number, deck_code: string) => ({ rank, player_name: `選手${rank}`, deck_code });

const respond = (body: unknown, ok = true) =>
  vi.fn(async (url: string) => {
    void url;
    return { ok, json: async () => body } as Response;
  });

// 応答の then が流れ終わるのを待つ
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("cityleagueResultEventIdOfPath", () => {
  it("個別ページのパスだけを大会の ID にする", () => {
    expect(cityleagueResultEventIdOfPath("/cityleague_results/953192")).toBe(953192);
    expect(cityleagueResultEventIdOfPath("/cityleague_results")).toBeUndefined();
    expect(cityleagueResultEventIdOfPath("/cityleague_results/dates/2026-12-20")).toBeUndefined();
    expect(cityleagueResultEventIdOfPath("/cityleague_results/953192/skeleton_hint")).toBeUndefined();
    expect(cityleagueResultEventIdOfPath("/records/953192")).toBeUndefined();
  });
});

describe("サーバが作った手がかり", () => {
  it("リンク元が覚えようとするもの(9位以下は人数だけ)で上書きしない", () => {
    const results = [entry(1, "a"), entry(9, "b")];
    rememberCityleagueResultHint(101, { event, results, deckNames: { a: "名前A", b: "名前B" } });

    // 一覧のカードを押したとき
    rememberCityleagueResult(
      { ...event, date: new Date("2026-11-22T00:00:00+09:00") },
      {
        official_event_id: 101,
        results: [entry(1, "a")],
        unlisted: { count: 1, deck_code_count: 1 },
      } as unknown as CityleagueResultType,
    );
    // リンクの一覧を押したとき
    rememberCityleagueEvent(101, { ...event, shop_name: "一覧の店" });

    expect(cityleagueResultSkeletonHint(101)).toEqual({
      event,
      results,
      deckNames: { a: "名前A", b: "名前B" },
    });
  });
});

describe("prefetchCityleagueResultHint", () => {
  it("手がかりを取りに行き、届いたら覚える", async () => {
    const hint = { event, results: [entry(1, "a")], deckNames: { a: "名前A" } };
    const fetchMock = respond({ hint });
    vi.stubGlobal("fetch", fetchMock);

    prefetchCityleagueResultHint(201);
    expect(fetchMock.mock.calls[0][0]).toBe("/cityleague_results/201/skeleton_hint");
    // 届くまでは何も覚えていない(骨格はリンク元が覚えたことで出る)
    expect(cityleagueResultSkeletonHint(201)).toEqual({});

    await settle();
    expect(cityleagueResultSkeletonHint(201)).toEqual(hint);
  });

  it("押し直しのたびには取り直さない。しばらく経てば取り直す", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const fetchMock = respond({ hint: { event } });
    vi.stubGlobal("fetch", fetchMock);

    prefetchCityleagueResultHint(202);
    prefetchCityleagueResultHint(202);
    await settle();
    prefetchCityleagueResultHint(202);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 61_000);
    prefetchCityleagueResultHint(202);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("作れなかった・断られた・失敗したときは何も覚えず、次に触れたときに取り直す", async () => {
    for (const fetchMock of [
      respond({ hint: null }),
      respond({}, false),
      vi.fn(async () => {
        throw new Error("offline");
      }),
    ]) {
      vi.stubGlobal("fetch", fetchMock);

      prefetchCityleagueResultHint(203);
      await settle();
      expect(cityleagueResultSkeletonHint(203)).toEqual({});

      prefetchCityleagueResultHint(203);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      await settle();
    }
  });
});
