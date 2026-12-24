import { afterEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));

const getChampionsleagueLeagueView = vi.fn();
vi.mock("@app/utils/championsleagueLeagueServer", () => ({
  getChampionsleagueLeagueView: (...args: unknown[]) => getChampionsleagueLeagueView(...args),
}));

const { default: ChampionsleagueLeagueLayout } =
  await import("@app/cityleague_results/championsleagues/[id]/[league]/layout");

const render = () =>
  ChampionsleagueLeagueLayout({
    children: null,
    params: Promise.resolve({ id: "cl2025_tokyo", league: "senior" }),
  });

afterEach(() => {
  vi.resetAllMocks();
});

describe("/cityleague_results/championsleagues/[id]/[league] の layout", () => {
  it("ページごと開いたときは、区分のことをサーバで取り、区分ページのパスと一緒に渡す", async () => {
    request.headers = new Headers({ "sec-fetch-dest": "document" });
    getChampionsleagueLeagueView.mockResolvedValue({ leagueName: "シニアリーグ" });

    const element = await render();

    expect(getChampionsleagueLeagueView).toHaveBeenCalledWith("cl2025_tokyo", "senior");
    expect(element.props.href).toBe("/cityleague_results/championsleagues/cl2025_tokyo/senior");
    expect(element.props.hint).toEqual({ leagueName: "シニアリーグ" });
  });

  // 待つと、押してから骨格が出るまでが遅くなる。そちらは手前の画面が覚えたことを使う
  it("画面の中の移動では取らない", async () => {
    request.headers = new Headers({ "sec-fetch-dest": "empty" });

    const element = await render();

    expect(getChampionsleagueLeagueView).not.toHaveBeenCalled();
    expect(element.props.hint).toBeUndefined();
  });
});
