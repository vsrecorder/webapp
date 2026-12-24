import { afterEach, describe, expect, it, vi } from "vitest";

const fetchCoreApi = vi.fn();
vi.mock("@app/utils/coreApiFetch", () => ({ fetchCoreApi: (url: string) => fetchCoreApi(url) }));
vi.mock("@app/utils/upstreamToken", () => ({ signUpstreamToken: () => "token" }));

const { getQuickRecordSkeletonHint } = await import("@app/utils/quickRecordServer");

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
