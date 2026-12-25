import { afterEach, describe, expect, it, vi } from "vitest";

import { NextRequest } from "next/server";

/*
 * 記録一覧の件数だけを取る(GET /api/records?count_only=1)。
 *
 * 絞り込んで0件のタブが、「すべて」のタブに当たる記録があるかを確かめるのに使う。
 * 一覧の1ページはカードの周辺情報のために上流へ何十本も取りに行くので、件数だけのときは
 * 上流の一覧を1件だけ取り、先頭のページに付く total_count を読む(上流への取得は1本)。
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

const { GET } = await import("@app/api/records/route");

const get = (path: string) => GET(new NextRequest("http://localhost" + path));

afterEach(() => {
  auth.mockReset();
  fetchUpstream.mockReset();
});

describe("GET /api/records?count_only=1", () => {
  it("上流の一覧を1件だけ取り、件数だけを返す(周辺情報は取らない)", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    fetchUpstream.mockResolvedValue({
      limit: 1,
      total_count: 12,
      records: [{ cursor: "c", data: { id: "r1", deck_id: "d1", official_event_id: 5 } }],
    });

    const res = await get(
      "/api/records?count_only=1&event_type=all&deck_id=01KDECK0000000000000000002&q=" +
        encodeURIComponent("リザードン"),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ total_count: 12 });

    // 上流へは1本だけ。条件はそのまま渡り、1件だけ・先頭から取る
    expect(fetchUpstream).toHaveBeenCalledTimes(1);
    const url = new URL(fetchUpstream.mock.calls[0][0], "http://upstream");
    expect(url.pathname).toBe("/api/v1beta/records");
    expect(url.searchParams.get("limit")).toBe("1");
    expect(url.searchParams.get("cursor")).toBe("");
    expect(url.searchParams.get("event_type")).toBe("all");
    expect(url.searchParams.get("deck_id")).toBe("01KDECK0000000000000000002");
    expect([...url.searchParams.values()]).toContain("リザードン");
  });

  it("続きの位置(cursor)が付いていても、先頭から数える(件数は先頭のページにだけ付く)", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    fetchUpstream.mockResolvedValue({ total_count: 3, records: [] });

    await get("/api/records?count_only=1&event_type=all&cursor=abc");

    const url = new URL(fetchUpstream.mock.calls[0][0], "http://upstream");
    expect(url.searchParams.get("cursor")).toBe("");
  });

  it("件数を返さない上流では、項目を省く(呼び出し側は案内を出さない)", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    fetchUpstream.mockResolvedValue({ records: [] });

    const res = await get("/api/records?count_only=1&event_type=all");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
  });

  it("未ログインなら 401 で、上流へは行かない", async () => {
    auth.mockResolvedValue(null);

    const res = await get("/api/records?count_only=1&event_type=all");

    expect(res.status).toBe(401);
    expect(fetchUpstream).not.toHaveBeenCalled();
  });
});
