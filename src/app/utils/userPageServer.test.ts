import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { UpstreamError } from "@app/utils/upstream";

/*
 * トレーナー情報のページ(/users)が、カードの最初の描画に使う値をサーバで取る部分。
 * ページの描画がここを待つので、「失敗しても遅くてもページを止めない」ことと、
 * 「未連携(null)」と「取れなかった(undefined)」を取り違えないことを見る。
 */
// upstreamToken が読み込む認証(next-auth)は、ここでは使わない
vi.mock("@app/auth", () => ({ auth: vi.fn() }));

const fetchUpstream = vi.fn();
vi.mock("@app/utils/upstream", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/upstream")>()),
  fetchUpstream: (...args: unknown[]) => fetchUpstream(...args),
}));

const fetchCoreApi = vi.fn();
vi.mock("@app/utils/coreApiFetch", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/coreApiFetch")>()),
  fetchCoreApi: (...args: unknown[]) => fetchCoreApi(...args),
}));

beforeAll(() => {
  vi.stubEnv("VSRECORDER_JWT_SECRET", "test-secret");
  vi.stubEnv("VSRECORDER_DOMAIN", "upstream.test");
});

const { USER_PAGE_TIMEOUT_MS, getUserPageInitialData } = await import("@app/utils/userPageServer");

const user = { id: "uid-1", created_at: "2024-09-01T00:00:00+09:00", name: "ソウタ", image_url: "" };
const userPlayer = { user_id: "uid-1", player_id: "0045780037", locked_until: "2026-01-01T00:00:00+09:00" };
const myGyms = { limit: 5, count: 0, user_gyms: [] };

// URL ごとに上流の応答を決める
function respond({
  userResult = Promise.resolve(user) as Promise<unknown>,
  playerResponse = Promise.resolve(new Response(JSON.stringify(userPlayer), { status: 200 })),
  gymsResult = Promise.resolve(myGyms) as Promise<unknown>,
} = {}) {
  fetchUpstream.mockImplementation((url: string) =>
    url.endsWith("/my_gyms") ? gymsResult : userResult,
  );
  fetchCoreApi.mockImplementation(() => playerResponse);
}

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("getUserPageInitialData", () => {
  it("3枚ぶんを取り、取った時刻を添える", async () => {
    respond();
    const before = Date.now();

    const data = await getUserPageInitialData("uid-1");

    expect(data).toMatchObject({ user, userPlayer, myGyms });
    expect(data.fetchedAt).toBeGreaterThanOrEqual(before);

    const urls = fetchUpstream.mock.calls.map(([url]) => url).sort();
    expect(urls).toEqual([
      "https://upstream.test/api/v1beta/users/my_gyms",
      "https://upstream.test/api/v1beta/users/uid-1",
    ]);
    expect(fetchCoreApi.mock.calls[0][0]).toBe("https://upstream.test/api/v1beta/usersplayers");

    // どれも本人の署名付きで、待つ上限を付けて取る
    for (const [, init] of [...fetchUpstream.mock.calls, ...fetchCoreApi.mock.calls]) {
      expect(init.headers.Authorization).toMatch(/^Bearer /);
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it("未連携(上流の 404)は null にする(カードは取りに行かず「未連携」を出す)", async () => {
    respond({ playerResponse: Promise.resolve(new Response(null, { status: 404 })) });

    expect((await getUserPageInitialData("uid-1")).userPlayer).toBeNull();
  });

  it("連携の機能を止めているとき(503)は undefined にして、カードに任せる", async () => {
    respond({ playerResponse: Promise.resolve(new Response("{}", { status: 503 })) });

    const data = await getUserPageInitialData("uid-1");

    expect(data.userPlayer).toBeUndefined();
    // ほかのカードの値は取れている
    expect(data.user).toEqual(user);
  });

  it("取れなかったものだけ undefined にして、ページは止めない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    respond({
      userResult: Promise.reject(new UpstreamError(500, { error: "boom" })),
      playerResponse: Promise.reject(new Error("network")),
      gymsResult: Promise.reject(new DOMException("timeout", "TimeoutError")),
    });

    const data = await getUserPageInitialData("uid-1");

    expect(data.user).toBeUndefined();
    expect(data.userPlayer).toBeUndefined();
    expect(data.myGyms).toBeUndefined();
    expect(typeof data.fetchedAt).toBe("number");
  });

  it("待つ上限は、アクセスキーの一覧やホームの各パネルと同じ長さ", () => {
    expect(USER_PAGE_TIMEOUT_MS).toBe(2500);
  });
});
