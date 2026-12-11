import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { UpstreamError } from "@app/utils/upstream";

/*
 * アクセスキーの一覧の、サーバ側の取得。ユーザページ(/users)の描画がここを待つので、
 * 「失敗しても遅くてもページを止めない」ことと、上流の応答の読み替えを見る。
 */
// upstreamToken が読み込む認証(next-auth)は、ここでは使わない
vi.mock("@app/auth", () => ({ auth: vi.fn() }));

const fetchUpstream = vi.fn();
vi.mock("@app/utils/upstream", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/upstream")>()),
  fetchUpstream: (...args: unknown[]) => fetchUpstream(...args),
}));

beforeAll(() => {
  vi.stubEnv("VSRECORDER_JWT_SECRET", "test-secret");
  vi.stubEnv("VSRECORDER_DOMAIN", "upstream.test");
});

const { API_TOKENS_PAGE_TIMEOUT_MS, fetchApiTokens, getApiTokensForPage } = await import(
  "@app/utils/apiTokenServer"
);

const apiToken = {
  id: "01KZNTTDTF88D814T7GQHGYNTX",
  name: "Muse",
  token_hint: "AAAA",
  created_at: "2026-12-11T12:00:00+09:00",
  expires_at: "2027-03-11T12:00:00+09:00",
  expired: false,
  last_used_at: null,
};

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("fetchApiTokens", () => {
  it("上流の一覧をそのまま返す", async () => {
    fetchUpstream.mockResolvedValue({ enabled: true, limit: 5, api_tokens: [apiToken] });

    expect(await fetchApiTokens("jwt")).toEqual({ enabled: true, limit: 5, api_tokens: [apiToken] });

    const [url, init] = fetchUpstream.mock.calls[0];
    expect(url).toBe("https://upstream.test/api/v1beta/users/api_tokens");
    expect(init.headers.Authorization).toBe("Bearer jwt");
  });

  it.each([
    ["本文が無い", null, { enabled: false, limit: 0, api_tokens: [] }],
    ["enabled が無い(古い版)", { limit: 5, api_tokens: [apiToken] }, { enabled: false, limit: 5, api_tokens: [apiToken] }],
    ["enabled が真偽値でない", { enabled: "true", limit: 5, api_tokens: [] }, { enabled: false, limit: 5, api_tokens: [] }],
    ["limit が数でない", { enabled: true, limit: "5", api_tokens: [] }, { enabled: true, limit: 0, api_tokens: [] }],
    ["api_tokens が配列でない", { enabled: true, limit: 5, api_tokens: null }, { enabled: true, limit: 5, api_tokens: [] }],
    ["api_tokens がオブジェクト", { enabled: true, limit: 5, api_tokens: {} }, { enabled: true, limit: 5, api_tokens: [] }],
  ])("%s 応答は、画面が前提にしている形へ揃える", async (_label, body, expected) => {
    fetchUpstream.mockResolvedValue(body);

    expect(await fetchApiTokens("jwt")).toEqual(expected);
  });

  it("上流にこの機能が無い(404)なら、無効・0本として返す", async () => {
    fetchUpstream.mockRejectedValue(new UpstreamError(404, { message: "not found" }));

    expect(await fetchApiTokens("jwt")).toEqual({ enabled: false, limit: 0, api_tokens: [] });
  });

  it("それ以外の失敗は投げる(呼び出し側が、失敗として扱う)", async () => {
    fetchUpstream.mockRejectedValue(new UpstreamError(500, { message: "internal server error" }));

    await expect(fetchApiTokens("jwt")).rejects.toBeInstanceOf(UpstreamError);
  });
});

describe("getApiTokensForPage", () => {
  it("取れたら、一覧と取った時刻を返す", async () => {
    fetchUpstream.mockResolvedValue({ enabled: true, limit: 5, api_tokens: [apiToken] });
    const before = Date.now();

    const result = await getApiTokensForPage("u1");

    expect(result?.list).toEqual({
      enabled: true,
      limit: 5,
      api_tokens: [apiToken],
    });
    // カードが「取りたてか」を見分けるのに使う(utils/serverSnapshot.ts)
    expect(result?.fetchedAt).toBeGreaterThanOrEqual(before);
    expect(result?.fetchedAt).toBeLessThanOrEqual(Date.now());
    // uid で署名した JWT を渡す
    expect(fetchUpstream.mock.calls[0][1].headers.Authorization).toMatch(/^Bearer .+\..+\..+$/);
  });

  it("待つ上限を付けて取る(ここで固まると、ページの応答そのものが遅れる)", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchUpstream.mockResolvedValue({ enabled: true, limit: 5, api_tokens: [] });

    await getApiTokensForPage("u1");

    expect(timeout).toHaveBeenCalledWith(API_TOKENS_PAGE_TIMEOUT_MS);
    expect(API_TOKENS_PAGE_TIMEOUT_MS).toBeLessThanOrEqual(3000);
    expect(fetchUpstream.mock.calls[0][1].signal).toBe(timeout.mock.results[0].value);
  });

  it.each([
    ["上流の 500", new UpstreamError(500, { message: "internal server error" })],
    ["上流に届かない", new UpstreamError(503, { error: "upstream unreachable" }, false)],
    ["時間切れ", Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" })],
    ["想定外の例外", new TypeError("boom")],
  ])("%s でも投げずに null を返す(ページは出し、カードが取り直す)", async (_label, error) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchUpstream.mockRejectedValue(error);

    expect(await getApiTokensForPage("u1")).toBeNull();
  });
});
