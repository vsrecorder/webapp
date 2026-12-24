import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const getRecordSkeletonHint = vi.fn();
vi.mock("@app/auth", () => ({ auth: () => auth() }));
vi.mock("@app/utils/recordSkeletonServer", () => ({
  getRecordSkeletonHint: (...args: unknown[]) => getRecordSkeletonHint(...args),
}));

const { GET } = await import("./route");

const call = () =>
  GET(
    new NextRequest("https://example.com/api/records/r1/skeleton_hint", {
      headers: { cookie: "seen=1" },
    }),
    { params: Promise.resolve({ id: "r1" }) },
  );

afterEach(() => {
  auth.mockReset();
  getRecordSkeletonHint.mockReset();
});

describe("GET /api/records/[id]/skeleton_hint", () => {
  it("未ログインでは取りに行かず 401 を返す", async () => {
    auth.mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    expect(getRecordSkeletonHint).not.toHaveBeenCalled();
  });

  it("ログイン中の本人の ID と cookie で手がかりを作って返す", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    getRecordSkeletonHint.mockResolvedValue({ hasDeck: false, matchCount: 2 });

    const res = await call();

    expect(await res.json()).toEqual({ hint: { hasDeck: false, matchCount: 2 } });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const [userId, recordId, cookie] = getRecordSkeletonHint.mock.calls[0];
    expect([userId, recordId, cookie("seen"), cookie("none")]).toEqual(["u1", "r1", "1", undefined]);
  });
});
