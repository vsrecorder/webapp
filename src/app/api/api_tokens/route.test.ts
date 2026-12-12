import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { NextRequest } from "next/server";

import { UpstreamError } from "@app/utils/upstream";

/*
 * アクセスキーの一覧と発行(BFF)。上流への中継と、次の3点を見る。
 *
 *   - ブラウザへ 404 を返さない(上流がまだこの機能を持たない版でも)
 *   - 発行では、決まった2項目だけを上流へ渡す
 *   - キーを含む応答を、途中の経路に残させない(no-store)
 */
const auth = vi.fn();
vi.mock("@app/auth", () => ({ auth: () => auth() }));

const fetchUpstream = vi.fn();
vi.mock("@app/utils/upstream", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/upstream")>()),
  fetchUpstream: (...args: unknown[]) => fetchUpstream(...args),
}));

beforeAll(() => {
  // 上流へ渡す JWT の署名に使う(値はテスト用)
  vi.stubEnv("VSRECORDER_JWT_SECRET", "test-secret");
  vi.stubEnv("VSRECORDER_DOMAIN", "upstream.test");
});

const { GET, POST } = await import("@app/api/api_tokens/route");
const { API_TOKEN_UPSTREAM_TIMEOUT_MS } = await import("@app/utils/apiTokenServer");
const { API_TOKEN_REQUEST_TIMEOUT_MS } = await import("@app/utils/apiToken");

const PLAINTEXT = "vsr_pat_" + "A".repeat(43);

const apiToken = {
  id: "01KZNTTDTF88D814T7GQHGYNTX",
  name: "Muse",
  token_hint: "AAAA",
  created_at: "2026-12-11T12:00:00+09:00",
  expires_at: "2027-03-11T12:00:00+09:00",
  expired: false,
  last_used_at: null,
};

const post = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/api_tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const signedIn = () => auth.mockResolvedValue({ user: { id: "u1" } });

afterEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/api_tokens", () => {
  it("未ログインなら 401 で、上流は呼ばない", async () => {
    auth.mockResolvedValue(null);

    const res = await GET();

    expect(res.status).toBe(401);
    expect(fetchUpstream).not.toHaveBeenCalled();
  });

  it("上流の一覧を返し、保存させない", async () => {
    signedIn();
    fetchUpstream.mockResolvedValue({ enabled: true, limit: 5, api_tokens: [apiToken] });

    const res = await GET();

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ enabled: true, limit: 5, api_tokens: [apiToken] });

    const [url, init] = fetchUpstream.mock.calls[0];
    expect(url).toBe("https://upstream.test/api/v1beta/users/api_tokens");
    expect(init.method).toBe("GET");
    expect(init.headers.Authorization).toMatch(/^Bearer .+\..+\..+$/);
  });

  it("上流がまだこの機能を持たない(404)なら、無効・0本として 200 で返す", async () => {
    signedIn();
    fetchUpstream.mockRejectedValue(new UpstreamError(404, { message: "404 page not found" }));

    const res = await GET();

    // 404 のまま返すと、ユーザページを開くたびに fail2ban の数に入る
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ enabled: false, limit: 0, api_tokens: [] });
  });

  it("項目の欠けた応答は、画面が前提にしている形へ揃える", async () => {
    signedIn();
    fetchUpstream.mockResolvedValue({ limit: 5 });

    const res = await GET();

    expect(await res.json()).toEqual({ enabled: false, limit: 5, api_tokens: [] });
  });

  it("上流の失敗は、そのステータスのまま返す", async () => {
    signedIn();
    fetchUpstream.mockRejectedValue(new UpstreamError(500, { message: "internal server error" }));

    const res = await GET();

    expect(res.status).toBe(500);
  });
});

describe("POST /api/api_tokens", () => {
  it("未ログインなら 401 で、上流は呼ばない", async () => {
    auth.mockResolvedValue(null);

    const res = await post({ name: "Muse", expires_in_days: 90 });

    expect(res.status).toBe(401);
    expect(fetchUpstream).not.toHaveBeenCalled();
  });

  it("発行できたら 201 でキーを返し、保存させない", async () => {
    signedIn();
    fetchUpstream.mockResolvedValue({ ...apiToken, token: PLAINTEXT });

    const res = await post({ name: "Muse", expires_in_days: 90 });

    expect(res.status).toBe(201);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ ...apiToken, token: PLAINTEXT });
  });

  it("上流へは名前と期限だけを渡す", async () => {
    signedIn();
    fetchUpstream.mockResolvedValue({ ...apiToken, token: PLAINTEXT });

    await post({ name: "Muse", expires_in_days: 30, user_id: "other", scope: "write" });

    const [url, init] = fetchUpstream.mock.calls[0];
    expect(url).toBe("https://upstream.test/api/v1beta/users/api_tokens");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ name: "Muse", expires_in_days: 30 });
  });

  it.each([
    ["壊れた JSON", "{"],
    ["オブジェクトでない", "[]"],
    ["名前が無い", { expires_in_days: 90 }],
    ["名前が文字列でない", { name: 1, expires_in_days: 90 }],
    ["期限が無い", { name: "Muse" }],
    ["期限が整数でない", { name: "Muse", expires_in_days: "90" }],
    ["期限が小数", { name: "Muse", expires_in_days: 90.5 }],
  ])("%s なら 400 で、上流は呼ばない", async (_label, body) => {
    signedIn();

    const res = await post(body);

    expect(res.status).toBe(400);
    expect(fetchUpstream).not.toHaveBeenCalled();
  });

  it.each([409, 429, 503])("上流の %i は、そのまま返す", async (status) => {
    signedIn();
    fetchUpstream.mockRejectedValue(new UpstreamError(status, { message: "upstream says no" }));

    const res = await post({ name: "Muse", expires_in_days: 90 });

    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ message: "upstream says no" });
  });

  it("上流への中継に、画面の上限より短い待ちの上限を付ける", async () => {
    signedIn();
    fetchUpstream.mockResolvedValue({ ...apiToken, token: PLAINTEXT });
    const timeout = vi.spyOn(AbortSignal, "timeout");

    await post({ name: "Muse", expires_in_days: 90 });

    expect(timeout).toHaveBeenCalledWith(API_TOKEN_UPSTREAM_TIMEOUT_MS);
    expect(fetchUpstream.mock.calls[0][1].signal).toBe(timeout.mock.results[0].value);
    // 画面が自分の時間切れになる前に、理由の分かる応答を返せる長さ
    expect(API_TOKEN_UPSTREAM_TIMEOUT_MS).toBeLessThan(API_TOKEN_REQUEST_TIMEOUT_MS);

    timeout.mockRestore();
  });

  it("上流が時間内に応答しなければ、500 にせず 504 で返し、保存させない", async () => {
    signedIn();
    fetchUpstream.mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError"));

    const res = await post({ name: "Muse", expires_in_days: 90 });

    expect(res.status).toBe(504);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    await expect(res.json()).resolves.toEqual({ error: "upstream timed out" });
  });

  it("上流がまだこの機能を持たない(404)なら、404 ではなく 503 で返す", async () => {
    signedIn();
    fetchUpstream.mockRejectedValue(new UpstreamError(404, { message: "404 page not found" }));

    const res = await post({ name: "Muse", expires_in_days: 90 });

    expect(res.status).toBe(503);
  });
});
