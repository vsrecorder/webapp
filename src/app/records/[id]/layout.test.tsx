import { afterEach, describe, expect, it, vi } from "vitest";

const headerValues = new Map<string, string>();
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (name: string) => headerValues.get(name) ?? null }),
  cookies: async () => ({
    get: (name: string) => (name === "nextStepDismissed" ? { value: '["r9"]' } : undefined),
  }),
}));

const auth = vi.fn();
vi.mock("@app/auth", () => ({ auth: () => auth() }));

const getRecordSkeletonHint = vi.fn();
vi.mock("@app/utils/recordSkeletonServer", () => ({
  getRecordSkeletonHint: (...args: unknown[]) => getRecordSkeletonHint(...args),
}));

const { default: RecordLayout } = await import("@app/records/[id]/layout");

const render = () => RecordLayout({ children: null, params: Promise.resolve({ id: "r1" }) });

afterEach(() => {
  headerValues.clear();
  vi.resetAllMocks();
});

describe("/records/[id] の layout", () => {
  it("ページごと開いたときは、骨格の手がかりをサーバで取って渡す", async () => {
    headerValues.set("sec-fetch-dest", "document");
    auth.mockResolvedValue({ user: { id: "u1" } });
    getRecordSkeletonHint.mockResolvedValue({ hasDeck: false, matchCount: 5 });

    const element = await render();

    expect(getRecordSkeletonHint).toHaveBeenCalledWith("u1", "r1", expect.any(Function));
    // 閉じた案内を骨格に置かないよう、cookie を引けるようにして渡す
    const cookie = getRecordSkeletonHint.mock.calls[0][2] as (name: string) => string | undefined;
    expect(cookie("nextStepDismissed")).toBe('["r9"]');
    expect(cookie("recordingDismissed")).toBeUndefined();
    expect(element.props.hint).toEqual({ hasDeck: false, matchCount: 5 });
  });

  // 待つと、押してから骨格が出るまでが遅くなる
  it("アプリの中の移動では取らない", async () => {
    headerValues.set("sec-fetch-dest", "empty");
    auth.mockResolvedValue({ user: { id: "u1" } });

    const element = await render();

    expect(getRecordSkeletonHint).not.toHaveBeenCalled();
    expect(element.props.hint).toBeUndefined();
  });

  // iOS Safari 16.4 より前などは Sec-Fetch-Dest を送らない
  it("Sec-Fetch-Dest を送らないブラウザでも、ページごと開いたときは取る", async () => {
    headerValues.set("accept", "text/html,application/xhtml+xml");
    auth.mockResolvedValue({ user: { id: "u1" } });
    getRecordSkeletonHint.mockResolvedValue({ hasDeck: true, matchCount: 2 });

    const element = await render();

    expect(element.props.hint).toEqual({ hasDeck: true, matchCount: 2 });
  });

  it("Sec-Fetch-Dest を送らないブラウザの、アプリの中の移動では取らない", async () => {
    headerValues.set("accept", "*/*");
    auth.mockResolvedValue({ user: { id: "u1" } });

    const element = await render();

    expect(getRecordSkeletonHint).not.toHaveBeenCalled();
    expect(element.props.hint).toBeUndefined();
  });

  it("未ログインでは取らない(ログイン画面へ送るのは page)", async () => {
    headerValues.set("sec-fetch-dest", "document");
    auth.mockResolvedValue(null);

    await render();

    expect(getRecordSkeletonHint).not.toHaveBeenCalled();
  });
});
