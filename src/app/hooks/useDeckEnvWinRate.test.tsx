// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";

import { useDeckEnvWinRate } from "@app/hooks/useDeckEnvWinRate";
import { lastWeekValue } from "@app/utils/week";

const USAGE = {
  decks: [
    { fingerprint: "s1,s2", count: 30, win_rate: 0.52, usage_rate: 0.6 },
    { fingerprint: "s3", count: 20, win_rate: 0.48, usage_rate: 0.4 },
  ],
};

// SWR のキャッシュはテスト間で共有されるので、毎回切り離す
function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      {children}
    </SWRConfig>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useDeckEnvWinRate", () => {
  it("デッキが届く前から取得を始め、届いたら突き合わせて環境平均勝率を返す", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      void url;
      return Response.json(USAGE);
    });
    vi.stubGlobal("fetch", fetchMock);

    // 最初はデッキ(スプライト)がまだ無い
    const { result, rerender } = renderHook(
      ({ ids }: { ids: string[] | null }) => useDeckEnvWinRate(true, ids),
      { wrapper, initialProps: { ids: null as string[] | null } },
    );

    // デッキを待たずに取りに行っている
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("grouping=exact");
    expect(result.current.winRate).toBeNull();

    // デッキが届いたら、取り直さずに突き合わせだけ行う(並びは問わない)
    rerender({ ids: ["s2", "s1"] });
    expect(result.current.winRate).toBe(0.52);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("環境に載っていないデッキ・スプライト未設定のデッキは null(取得は済んでいる)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(USAGE)));

    const { result, rerender } = renderHook(
      ({ ids }: { ids: string[] | null }) => useDeckEnvWinRate(true, ids),
      { wrapper, initialProps: { ids: ["s9"] as string[] | null } },
    );

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.winRate).toBeNull();

    rerender({ ids: [] });
    expect(result.current.ready).toBe(true);
    expect(result.current.winRate).toBeNull();
  });

  it("取得中は ready にせず、失敗したら「引けなかった」として ready にする", async () => {
    let respond: (res: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (respond = resolve))),
    );

    const { result } = renderHook(() => useDeckEnvWinRate(true, ["s1", "s2"]), { wrapper });

    expect(result.current.ready).toBe(false);

    await act(async () => {
      respond(new Response("{}", { status: 500 }));
    });

    // 待ちのまま止めない(価値メーターは環境併記なしで出す)
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.winRate).toBeNull();
  });

  it("無効なときは取得しない", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useDeckEnvWinRate(false, ["s1", "s2"]), { wrapper });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.ready).toBe(true);
    expect(result.current.winRate).toBeNull();
  });

  it("スプライト未設定のデッキは、突き合わせる相手が無いので取得しない", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useDeckEnvWinRate(true, []), { wrapper });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toEqual({ winRate: null, ready: true });
  });

  describe("サーバで突き合わせ済みの値(seed)があるとき", () => {
    const seed = { week: lastWeekValue(), spriteKey: "s1,s2", winRate: 0.52 };

    it("今のスプライトと一致していれば、取得せずにその値を返す", () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      // 並びが違っても同じ組なら一致
      const { result } = renderHook(() => useDeckEnvWinRate(true, ["s2", "s1"], seed), {
        wrapper,
      });

      expect(result.current).toEqual({ winRate: 0.52, ready: true });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("圏外(winRate が null)も、取得済みの結果としてそのまま返す", () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      const { result } = renderHook(
        () => useDeckEnvWinRate(true, ["s1", "s2"], { ...seed, winRate: null }),
        { wrapper },
      );

      expect(result.current).toEqual({ winRate: null, ready: true });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("デッキが届くまでは取りに行かず、届いて一致すればそのまま使う", () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      const { result, rerender } = renderHook(
        ({ ids }: { ids: string[] | null }) => useDeckEnvWinRate(true, ids, seed),
        { wrapper, initialProps: { ids: null as string[] | null } },
      );

      expect(result.current.ready).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();

      rerender({ ids: ["s1", "s2"] });
      expect(result.current).toEqual({ winRate: 0.52, ready: true });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("スプライトを編集して組が変わったら、取得して突き合わせ直す", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => Response.json(USAGE)));

      const { result, rerender } = renderHook(
        ({ ids }: { ids: string[] }) => useDeckEnvWinRate(true, ids, seed),
        { wrapper, initialProps: { ids: ["s1", "s2"] } },
      );
      expect(result.current.winRate).toBe(0.52);

      rerender({ ids: ["s3"] });
      expect(result.current.ready).toBe(false);

      await waitFor(() => expect(result.current.ready).toBe(true));
      expect(result.current.winRate).toBe(0.48);
    });

    it("週をまたいだ seed は使わず、取得する", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => Response.json(USAGE)));

      const { result } = renderHook(
        () => useDeckEnvWinRate(true, ["s1", "s2"], { ...seed, week: "2000-01-03", winRate: 0.9 }),
        { wrapper },
      );

      expect(result.current.ready).toBe(false);
      await waitFor(() => expect(result.current.ready).toBe(true));
      expect(result.current.winRate).toBe(0.52);
    });
  });
});
