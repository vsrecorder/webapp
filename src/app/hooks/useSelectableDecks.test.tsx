// @vitest-environment jsdom
import { ReactNode } from "react";

import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useSelectableDecks } from "@app/hooks/useSelectableDecks";

// テストごとに SWR のキャッシュを分ける
const wrapper = ({ children }: { children: ReactNode }) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useSelectableDecks", () => {
  it("取得に失敗しても裏で取り直さず、retry で取り直す", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: "01KDECK0000000000000000001", name: "ドラパルトex", archived: true }]), {
          status: 200,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useSelectableDecks(true), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));

    // SWR の既定なら数秒〜で取り直す。1分進めても取り直していない
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.isError).toBe(true);

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.decks).toHaveLength(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.isError).toBe(false);
    expect(result.current.decks[0]).toEqual({
      id: "01KDECK0000000000000000001",
      name: "ドラパルトex",
      archived: true,
      sprites: [],
    });
  });
});
