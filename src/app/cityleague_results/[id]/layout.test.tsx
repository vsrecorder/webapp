import { afterEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));

const getCityleagueResultHint = vi.fn();
vi.mock("@app/utils/cityleagueResultServer", () => ({
  DIRECT_OPEN_DECK_SUMMARY_WAIT_MS: 400,
  getCityleagueResultHint: (...args: unknown[]) => getCityleagueResultHint(...args),
}));

const { default: CityleagueResultLayout } = await import("@app/cityleague_results/[id]/layout");

const render = (id: string) =>
  CityleagueResultLayout({ children: null, params: Promise.resolve({ id }) });

afterEach(() => {
  vi.resetAllMocks();
});

describe("/cityleague_results/[id] の layout", () => {
  it("ページごと開いたときは、骨格の手がかりをサーバで取って渡す", async () => {
    request.headers = new Headers({ "sec-fetch-dest": "document" });
    const hint = { results: [{ rank: 1, player_name: "優勝", deck_code: "a" }] };
    getCityleagueResultHint.mockResolvedValue(hint);

    const element = await render("953192");

    // 内訳がキャッシュに無い大会でも呼び名が揃うよう、待つ上限を渡す
    expect(getCityleagueResultHint).toHaveBeenCalledWith(953192, 400);
    expect(element.props.officialEventId).toBe(953192);
    expect(element.props.hint).toEqual(hint);
  });

  // 待つと、押してから骨格が出るまでが遅くなる
  it("画面の中の移動では取らない", async () => {
    request.headers = new Headers({ "sec-fetch-dest": "empty" });

    const element = await render("953192");

    expect(getCityleagueResultHint).not.toHaveBeenCalled();
    expect(element.props.hint).toBeUndefined();
  });

  it("取れなくても、手がかり無しでページは出す", async () => {
    request.headers = new Headers({ "sec-fetch-dest": "document" });
    getCityleagueResultHint.mockRejectedValue(new Error("down"));

    const element = await render("953192");

    expect(element.props.hint).toBeUndefined();
  });
});
