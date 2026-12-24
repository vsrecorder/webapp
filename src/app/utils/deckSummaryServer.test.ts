import { afterEach, describe, expect, it, vi } from "vitest";

import { getDeckSummary } from "@app/utils/deckSummaryServer";

vi.mock("@app/utils/deckcard", () => ({ isDeckCardDetail: (value: unknown) => value !== null }));
vi.mock("@app/utils/deckSummary", () => ({
  buildDeckSummary: (code: string) => ({ code, total: 60, mainPokemon: [], aceSpec: null, groups: [] }),
}));

// 応答を、こちらの好きな時点で返す
function deferredFetch() {
  const answers: ((response: Partial<Response> | Error) => void)[] = [];
  const fetchMock = vi.fn(
    () =>
      new Promise<Response>((resolve, reject) => {
        answers.push((response) =>
          response instanceof Error ? reject(response) : resolve(response as Response),
        );
      }),
  );
  vi.stubGlobal("fetch", fetchMock);

  return { fetchMock, answers };
}

const ok = { ok: true, json: async () => ({}) };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getDeckSummary", () => {
  it("取りに行っている最中の内訳は、別の要求からも同じ1回を待つ", async () => {
    const { fetchMock, answers } = deferredFetch();

    // 骨格の手がかりの経路が先に取りに行き、少し遅れてページ本体が同じデッキを取りに行く
    const fromHintRoute = getDeckSummary("aaaaaa-bbbbbb-cccccc");
    const fromPage = getDeckSummary("aaaaaa-bbbbbb-cccccc");
    const other = getDeckSummary("dddddd-eeeeee-ffffff");

    expect(fetchMock).toHaveBeenCalledTimes(2);

    answers.forEach((answer) => answer(ok));
    expect((await fromHintRoute)?.code).toBe("aaaaaa-bbbbbb-cccccc");
    expect(await fromPage).toBe(await fromHintRoute);
    expect((await other)?.code).toBe("dddddd-eeeeee-ffffff");
  });

  it("答えが返ったあとは、あらためて fetch に任せる(覚えるのは Next の Data Cache)", async () => {
    const { fetchMock, answers } = deferredFetch();

    const first = getDeckSummary("gggggg-hhhhhh-iiiiii");
    answers[0](ok);
    await first;

    void getDeckSummary("gggggg-hhhhhh-iiiiii");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    answers[1](ok);
  });

  it("失敗は null。次に取りに行けば、取り直す", async () => {
    const { fetchMock, answers } = deferredFetch();

    const failed = getDeckSummary("jjjjjj-kkkkkk-llllll");
    const sharing = getDeckSummary("jjjjjj-kkkkkk-llllll");
    answers[0](new Error("fetch failed"));
    expect(await failed).toBeNull();
    expect(await sharing).toBeNull();

    const refused = getDeckSummary("jjjjjj-kkkkkk-llllll");
    answers[1]({ ok: false });
    expect(await refused).toBeNull();

    const retried = getDeckSummary("jjjjjj-kkkkkk-llllll");
    answers[2](ok);
    expect((await retried)?.code).toBe("jjjjjj-kkkkkk-llllll");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("デッキコードが無ければ取りに行かない", async () => {
    const { fetchMock } = deferredFetch();

    expect(await getDeckSummary("")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
