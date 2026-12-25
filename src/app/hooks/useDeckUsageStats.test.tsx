// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useDeckUsageAllTime } from "@app/hooks/useDeckUsageStats";

import { DeckUsageStatType } from "@app/types/deck_usage_stat";

const usage = {
  decks: [{ deck_id: "d1", count: 3, wins: 2, losses: 1 }],
} as unknown as DeckUsageStatType;

// SWR のキャッシュはテスト間で共有されるので、毎回切り離す
function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      {children}
    </SWRConfig>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  // restoreAllMocks は stubGlobal を戻さない。差し替えた fetch を次のテストへ持ち越さない
  vi.unstubAllGlobals();
});

describe("useDeckUsageAllTime", () => {
  it("取得できたら deck_id ごとの戦績を返す", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => usage }) as Response),
    );

    const { result } = renderHook(() => useDeckUsageAllTime("u1"), { wrapper });

    await waitFor(() => expect(result.current.stats.get("d1")).toBeTruthy());
    expect(result.current.failed).toBe(false);
  });

  it("結果が出るまでは isLoading で、戦績が無いデッキと区別できる", async () => {
    let resolve: (res: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((r) => (resolve = r))),
    );

    const { result } = renderHook(() => useDeckUsageAllTime("u1"), { wrapper });

    // 空の Map だけ見ると「対戦記録が無い」と同じになる。取得中であることを別に伝える
    await waitFor(() => expect(result.current.isLoading).toBe(true));
    expect(result.current.stats.size).toBe(0);
    expect(result.current.failed).toBe(false);

    await act(async () => {
      resolve({ ok: true, json: async () => ({ decks: [] }) } as Response);
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.failed).toBe(false);
  });

  it("userId が無いあいだは取得しないので isLoading にしない", () => {
    vi.stubGlobal("fetch", vi.fn());

    const { result } = renderHook(() => useDeckUsageAllTime(null), { wrapper });

    expect(result.current.isLoading).toBe(false);
  });

  it("失敗したら空にせず failed で伝える", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 500 }) as Response),
    );

    const { result } = renderHook(() => useDeckUsageAllTime("u1"), { wrapper });

    // 空の Map のまま黙ると、デッキカードは「まだ使っていないデッキ」と同じ見た目になる
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.stats.size).toBe(0);
    expect(result.current.isLoading).toBe(false);
  });

  it("retry で取り直す", async () => {
    let call = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        call++;
        if (call === 1) return { ok: false, status: 500 } as Response;
        return { ok: true, json: async () => usage } as Response;
      }),
    );

    const { result } = renderHook(() => useDeckUsageAllTime("u1"), { wrapper });
    await waitFor(() => expect(result.current.failed).toBe(true));

    await act(async () => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.failed).toBe(false));
    expect(result.current.stats.get("d1")).toBeTruthy();
  });

  it("サーバで取れた値があるときは、裏の取り直しが失敗しても数字を消さない", async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 500 }) as Response);
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useDeckUsageAllTime("u1", usage), { wrapper });

    /*
     * 裏の取り直しが失敗し終えるまで待ってから確かめる。
     * サーバの値は最初から出ているので、待たずに確かめると、失敗が届く前にテストが終わる
     * (失敗で数字が消える作りになっていても通ってしまううえ、終わったあとに再描画が走る)。
     */
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() => expect(result.current.isValidating).toBe(false));

    // 表示中の戦績は残す(消すと出ていた数字が理由なく消える)
    expect(result.current.stats.get("d1")).toBeTruthy();
    expect(result.current.failed).toBe(false);
  });
});
