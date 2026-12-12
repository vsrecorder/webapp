import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { NextRequest } from "next/server";

import { UpstreamError } from "@app/utils/upstream";

/*
 * アクセスキーの無効化(BFF)。ID の形式を絞ってから上流へ渡すことと、
 * ブラウザへ 404 を返さないことを見る。
 */
const auth = vi.fn();
vi.mock("@app/auth", () => ({ auth: () => auth() }));

const fetchUpstream = vi.fn();
vi.mock("@app/utils/upstream", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/upstream")>()),
  fetchUpstream: (...args: unknown[]) => fetchUpstream(...args),
}));

beforeAll(() => {
  vi.stubEnv("VSRECORDER_JWT_SECRET", "test-secret");
  vi.stubEnv("VSRECORDER_DOMAIN", "upstream.test");
});

const { DELETE } = await import("@app/api/api_tokens/[id]/route");
const { API_TOKEN_UPSTREAM_TIMEOUT_MS } = await import("@app/utils/apiTokenServer");

const ID = "01KZNTTDTF88D814T7GQHGYNTX";

const del = (id: string) =>
  DELETE(new NextRequest(`http://localhost/api/api_tokens/${encodeURIComponent(id)}`, { method: "DELETE" }), {
    params: Promise.resolve({ id }),
  });

afterEach(() => {
  vi.clearAllMocks();
});

describe("DELETE /api/api_tokens/[id]", () => {
  it("未ログインなら 401 で、上流は呼ばない", async () => {
    auth.mockResolvedValue(null);

    const res = await del(ID);

    expect(res.status).toBe(401);
    expect(fetchUpstream).not.toHaveBeenCalled();
  });

  it("上流へ中継し、204 を本文なしで返す", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    fetchUpstream.mockResolvedValue(null);

    const res = await del(ID);

    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");

    const [url, init] = fetchUpstream.mock.calls[0];
    expect(url).toBe(`https://upstream.test/api/v1beta/users/api_tokens/${ID}`);
    expect(init.method).toBe("DELETE");
    expect(init.headers.Authorization).toMatch(/^Bearer .+\..+\..+$/);
  });

  it.each([
    ["短い", "01KZNTTDTF"],
    ["長い", ID + "0"],
    ["記号を含む", "01KZNTTDTF88D814T7GQHGYN-X"],
    ["パスをさかのぼる", ".."],
    ["別の経路を指す", "../../users/u2/decks/aaaa"],
  ])("ID が%sなら 400 で、上流は呼ばない", async (_label, id) => {
    auth.mockResolvedValue({ user: { id: "u1" } });

    const res = await del(id);

    expect(res.status).toBe(400);
    expect(fetchUpstream).not.toHaveBeenCalled();
  });

  it("上流の失敗は、そのステータスのまま返す", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    fetchUpstream.mockRejectedValue(new UpstreamError(500, { message: "internal server error" }));

    const res = await del(ID);

    expect(res.status).toBe(500);
  });

  it("上流への中継に待ちの上限を付け、時間内に応答しなければ 504 で返す", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchUpstream.mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError"));

    const res = await del(ID);

    expect(timeout).toHaveBeenCalledWith(API_TOKEN_UPSTREAM_TIMEOUT_MS);
    expect(fetchUpstream.mock.calls[0][1].signal).toBe(timeout.mock.results[0].value);
    expect(res.status).toBe(504);

    timeout.mockRestore();
  });

  it("上流がまだこの機能を持たない(404)なら、404 ではなく 503 で返す", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    fetchUpstream.mockRejectedValue(new UpstreamError(404, { message: "404 page not found" }));

    const res = await del(ID);

    expect(res.status).toBe(503);
  });
});
