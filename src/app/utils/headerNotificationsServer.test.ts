import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/*
 * ヘッダーのベルが最初に出す通知一覧を、サーバで取る部分。
 * ヘッダーは全ページの応答の頭にいるので、「遅くても失敗してもヘッダーを止めない」ことと、
 * 「取れなかった」を空の一覧(未読なし)と取り違えないことを見る。
 */
// upstreamToken が読み込む認証(next-auth)は、ここでは使わない
vi.mock("@app/auth", () => ({ auth: vi.fn() }));

const fetchCoreApi = vi.fn();
vi.mock("@app/utils/coreApiFetch", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/coreApiFetch")>()),
  fetchCoreApi: (...args: unknown[]) => fetchCoreApi(...args),
}));

beforeAll(() => {
  vi.stubEnv("VSRECORDER_JWT_SECRET", "test-secret");
  vi.stubEnv("VSRECORDER_DOMAIN", "upstream.test");
});

const { HEADER_NOTIFICATIONS_TIMEOUT_MS, getHeaderNotifications } = await import(
  "@app/utils/headerNotificationsServer"
);
const { NOTIFICATIONS_LIMIT } = await import("@app/utils/notificationList");

const notifications = [
  {
    id: "n-1",
    created_at: "2026-12-12T09:00:00+09:00",
    category: "streak",
    title: "今週も記録しました",
    body: "3週連続です",
    link_url: null,
    is_read: false,
  },
];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("getHeaderNotifications", () => {
  it("本人の通知一覧を、ベルと同じ件数で取る", async () => {
    fetchCoreApi.mockResolvedValue(json({ notifications }));

    await expect(getHeaderNotifications("uid-1")).resolves.toEqual(notifications);

    expect(fetchCoreApi).toHaveBeenCalledTimes(1);
    const [url, init] = fetchCoreApi.mock.calls[0];
    expect(url).toBe(`https://upstream.test/api/v1beta/notifications?limit=${NOTIFICATIONS_LIMIT}`);
    expect(init.method).toBe("GET");
    // 利用者ごとの内容なので、Next のデータキャッシュには載せない
    expect(init.cache).toBe("no-store");
    expect(init.headers.Authorization).toMatch(/^Bearer .+/);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("通知が1件も無いときは空の一覧を返す(取れなかったのとは区別する)", async () => {
    fetchCoreApi.mockResolvedValue(json({ notifications: [] }));

    await expect(getHeaderNotifications("uid-1")).resolves.toEqual([]);
  });

  it.each([
    ["上流が 500", () => Promise.resolve(json({ error: "internal server error" }, 500))],
    ["上流が 401", () => Promise.resolve(json({ error: "unauthorized" }, 401))],
    ["本文が JSON でない", () => Promise.resolve(new Response("<html>503</html>", { status: 200 }))],
    ["本文に一覧が無い", () => Promise.resolve(json({}))],
    // 200 以外は、本文に一覧らしきものがあっても信じない
    ["上流が 500 で、本文に一覧がある", () => Promise.resolve(json({ notifications }, 500))],
    ["上流が 206 で、本文に一覧がある", () => Promise.resolve(json({ notifications }, 206))],
    // 一覧が配列でなければ、そのままベルへ渡さない(渡すと描画で落ちる)
    ["一覧が null", () => Promise.resolve(json({ notifications: null }))],
    ["一覧が配列でない", () => Promise.resolve(json({ notifications: { 0: notifications[0] } }))],
    ["一覧が文字列", () => Promise.resolve(json({ notifications: "none" }))],
    ["繋がらない", () => Promise.reject(new TypeError("fetch failed"))],
  ])("%s ときは undefined を返し、投げない(ベルが自分で取る)", async (_name, respond) => {
    fetchCoreApi.mockImplementation(respond);

    await expect(getHeaderNotifications("uid-1")).resolves.toBeUndefined();
  });

  it("上流が遅いときは短い上限で諦める(ヘッダーを待たせない)", async () => {
    vi.useFakeTimers();

    // 中断されるまで返らない上流
    fetchCoreApi.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );

    let settled: unknown = "pending";
    const pending = getHeaderNotifications("uid-1").then((value) => {
      settled = value;
    });

    await vi.advanceTimersByTimeAsync(HEADER_NOTIFICATIONS_TIMEOUT_MS - 1);
    expect(settled).toBe("pending");

    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(settled).toBeUndefined();

    // ページの表示を目に見えて遅らせない長さに収まっている
    expect(HEADER_NOTIFICATIONS_TIMEOUT_MS).toBeLessThanOrEqual(500);
  });
});
