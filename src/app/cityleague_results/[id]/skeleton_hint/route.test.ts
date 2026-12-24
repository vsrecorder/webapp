import { afterEach, describe, expect, it, vi } from "vitest";

import { NextRequest } from "next/server";

const getCityleagueResultHint = vi.fn();
vi.mock("@app/utils/cityleagueResultServer", () => ({
  LINK_DECK_SUMMARY_WAIT_MS: 100,
  getCityleagueResultHint: (...args: unknown[]) => getCityleagueResultHint(...args),
}));

const { GET } = await import("@app/cityleague_results/[id]/skeleton_hint/route");

const get = (id: string) =>
  GET(new NextRequest(`http://localhost/cityleague_results/${id}/skeleton_hint`), {
    params: Promise.resolve({ id }),
  });

afterEach(() => {
  vi.resetAllMocks();
});

describe("GET /cityleague_results/[id]/skeleton_hint", () => {
  it("個別ページの骨格の手がかりを返す。カード内訳は、すぐ届くぶんだけ待つ", async () => {
    const hint = { results: [{ rank: 1, player_name: "優勝", deck_code: "a" }], deckNames: {} };
    getCityleagueResultHint.mockResolvedValue(hint);

    const res = await get("953192");

    expect(getCityleagueResultHint).toHaveBeenCalledWith(953192, 100);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ hint });
    // 大会ごとに中身が変わりうるので、どこにも置かせない。検索にも載せない
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("手がかりを作れない大会(結果が無いなど)・作る途中で失敗したときは null", async () => {
    getCityleagueResultHint.mockResolvedValue(undefined);
    expect(await (await get("1")).json()).toEqual({ hint: null });

    getCityleagueResultHint.mockRejectedValue(new Error("down"));
    const res = await get("2");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ hint: null });
  });

  it("数字でない ID は、大会として引かない", async () => {
    getCityleagueResultHint.mockResolvedValue(undefined);

    await get("12abc");

    expect(getCityleagueResultHint.mock.calls[0][0]).toBeNaN();
  });
});
