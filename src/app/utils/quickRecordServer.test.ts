import { afterEach, describe, expect, it, vi } from "vitest";

const fetchCoreApi = vi.fn();
vi.mock("@app/utils/coreApiFetch", () => ({ fetchCoreApi: (url: string) => fetchCoreApi(url) }));
vi.mock("@app/utils/upstreamToken", () => ({ signUpstreamToken: () => "token" }));

const { getQuickRecordDecks, getQuickRecordSkeletonHint } = await import("@app/utils/quickRecordServer");

const respond = (decks: () => unknown, records: () => unknown) =>
  fetchCoreApi.mockImplementation(async (url: string) =>
    url.includes("/decks/all") ? decks() : records(),
  );
const ok = (body: unknown) => new Response(JSON.stringify(body));

afterEach(() => {
  fetchCoreApi.mockReset();
});

describe("getQuickRecordSkeletonHint", () => {
  it("デッキと記録の有無を返す", async () => {
    respond(() => ok([{ id: "d1" }]), () => ok({ records: [] }));
    expect(await getQuickRecordSkeletonHint("u1")).toEqual({ hasDeck: true, hasRecord: false });

    respond(() => ok([]), () => ok({ records: [{}] }));
    expect(await getQuickRecordSkeletonHint("u2")).toEqual({ hasDeck: false, hasRecord: true });
  });

  it("取れなかったものは undefined(分からない)にし、骨格は止めない", async () => {
    respond(
      () => {
        throw new Error("down");
      },
      () => new Response("{}", { status: 500 }),
    );
    expect(await getQuickRecordSkeletonHint("u3")).toEqual({
      hasDeck: undefined,
      hasRecord: undefined,
    });
  });
});

describe("getQuickRecordDecks", () => {
  // クライアントの取り直し(BFF の /api/decks/all?sort=activity)と並びが違うと、差し替わった瞬間に選択肢の順が入れ替わる
  it("使用デッキの選択肢を、最近使った順で取る", async () => {
    respond(() => ok([{ id: "d1" }]), () => ok({ records: [] }));

    expect(await getQuickRecordDecks("u4")).toEqual([{ id: "d1" }]);
    expect(fetchCoreApi.mock.calls.map(([url]) => new URL(url).pathname + new URL(url).search)).toEqual([
      "/api/v1beta/decks/all?sort=activity",
    ]);
  });
});
