import { afterEach, describe, expect, it, vi } from "vitest";

import { NextRequest } from "next/server";

/*
 * 利用中のデッキの一覧(GET /api/decks/all)。
 *
 * 使用デッキの選択肢は ?sort=activity を付けて取り、上流へもそのまま渡す(最近使った順)。
 * 相棒デッキ・ダッシュボードなどは付けずに取り、これまでどおり登録の新しい順で返る。
 */

const auth = vi.fn();
vi.mock("@app/auth", () => ({ auth: () => auth() }));
vi.mock("@app/utils/upstreamToken", () => ({ signUpstreamToken: () => "token" }));

const fetchUpstream = vi.fn();
vi.mock("@app/utils/upstream", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/upstream")>()),
  fetchUpstream: (url: string) => fetchUpstream(url),
  upstreamUrl: (strings: TemplateStringsArray, ...values: unknown[]) => String.raw({ raw: strings }, ...values),
}));

const { GET } = await import("@app/api/decks/all/route");
const { DECK_OPTIONS_BFF_PATH } = await import("@app/utils/deckOptions");

const get = (path: string) => GET(new NextRequest("http://localhost" + path));

afterEach(() => {
  auth.mockReset();
  fetchUpstream.mockReset();
});

describe("GET /api/decks/all", () => {
  it("使用デッキの選択肢の取り方(並びの指定つき)は、上流へも並びを渡す", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    fetchUpstream.mockResolvedValue([{ id: "d1" }]);

    const res = await get(DECK_OPTIONS_BFF_PATH);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: "d1" }]);
    expect(fetchUpstream).toHaveBeenCalledWith("/api/v1beta/decks/all?sort=activity");
  });

  it("並びの指定が無ければ、これまでどおりの URL で取る", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    fetchUpstream.mockResolvedValue([]);

    await get("/api/decks/all");

    expect(fetchUpstream).toHaveBeenCalledWith("/api/v1beta/decks/all");
  });

  it("知らない並びは渡さない(上流は知らない並びを 400 にする)", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    fetchUpstream.mockResolvedValue([]);

    await get("/api/decks/all?sort=recent");
    await get("/api/decks/all?sort=");

    expect(fetchUpstream.mock.calls).toEqual([["/api/v1beta/decks/all"], ["/api/v1beta/decks/all"]]);
  });

  it("未ログインなら 401 で、上流へは行かない", async () => {
    auth.mockResolvedValue(null);

    const res = await get(DECK_OPTIONS_BFF_PATH);

    expect(res.status).toBe(401);
    expect(fetchUpstream).not.toHaveBeenCalled();
  });
});
