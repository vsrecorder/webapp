// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import { usePokemonSpriteNames } from "@app/hooks/usePokemonSpriteNames";

// SWR のキャッシュはテスト間で共有されるので、毎回切り離す
function wrapper({ children }: { children: React.ReactNode }) {
  return <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>;
}

const sprites = [
  { id: "0006", name: "リザードン", image_url: "" },
  { id: "0887", name: "ドラパルト", image_url: "" },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("usePokemonSpriteNames", () => {
  it("要るまでは取りに行かず、空を返す", async () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => new Response(JSON.stringify(sprites)));
    vi.stubGlobal("fetch", fetchMock);

    const { result, rerender } = renderHook(({ enabled }) => usePokemonSpriteNames(enabled), {
      wrapper,
      initialProps: { enabled: false },
    });
    expect(result.current.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();

    // 要るようになったら取り、ID(ゼロ埋めなし)から名前を引けるようにする
    rerender({ enabled: true });
    await waitFor(() => expect(result.current.get("887")).toBe("ドラパルト"));
    expect(result.current.get("6")).toBe("リザードン");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/pokemon-sprites");
  });

  it("取れなかった・想定外の形だったときは空のまま(検索は名前だけで続けられる)", async () => {
    const failed = vi.fn(async () => new Response("error", { status: 500 }));
    vi.stubGlobal("fetch", failed);
    const first = renderHook(() => usePokemonSpriteNames(true), { wrapper });
    await waitFor(() => expect(failed).toHaveBeenCalled());
    await waitFor(() => expect(first.result.current.size).toBe(0));
    first.unmount();

    const odd = vi.fn(async () => new Response(JSON.stringify({ data: sprites })));
    vi.stubGlobal("fetch", odd);
    const second = renderHook(() => usePokemonSpriteNames(true), { wrapper });
    await waitFor(() => expect(odd).toHaveBeenCalled());
    // 自動では取り直さない(失敗のたびに 1,400 件を取りに行かない)
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(odd).toHaveBeenCalledTimes(1);
    expect(second.result.current.size).toBe(0);
  });
});
