// @vitest-environment jsdom
import { ReactNode } from "react";

import { act, renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  deckCodesKey,
  getDeckCodeVersionNumber,
  useAddDeckCodeToCache,
  useDeckCodes,
  useRevalidateDeckCodes,
} from "@app/hooks/useDeckCodes";
import { DeckCodeType } from "@app/types/deck_code";

// 取得のたびに中身が変わるので、キャッシュが使われたか取り直したかを件数で判別できる
function makeDeckCodes(count: number): DeckCodeType[] {
  return Array.from({ length: count }, (_, i) => ({ id: `dc${count - i}` }) as DeckCodeType);
}

// SWR のキャッシュはテスト間で持ち越さない
function wrapper({ children }: { children: ReactNode }) {
  return (
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/*
 * サーバ上のバージョン件数を持つ fetch のスタブ。
 * テスト側で count を書き換えると、次に取り直したときだけ新しい件数が返る
 * (取り直しが起きなければ古い件数のまま＝今回直したバグの再現になる)。
 */
function stubFetch(initialCount: number) {
  const state = { count: initialCount, calls: [] as string[] };

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      state.calls.push(url);

      return {
        ok: true,
        json: async () => makeDeckCodes(state.count),
      } as Response;
    }),
  );

  return state;
}

describe("useDeckCodes", () => {
  it("デッキIDが無ければ取得しない", () => {
    const server = stubFetch(3);
    renderHook(() => useDeckCodes(null, null), { wrapper });

    expect(server.calls).toHaveLength(0);
  });

  it("デッキIDの一覧を取得する", async () => {
    stubFetch(3);
    const { result } = renderHook(() => useDeckCodes("deck1", "dc3"), { wrapper });

    await waitFor(() => expect(result.current.deckcodes).toHaveLength(3));
  });

  it("表示中のバージョンが変わると取り直す", async () => {
    const server = stubFetch(3);
    const { result, rerender } = renderHook(
      ({ watch }: { watch: string }) => useDeckCodes("deck1", watch),
      { wrapper, initialProps: { watch: "dc3" } },
    );

    await waitFor(() => expect(result.current.deckcodes).toHaveLength(3));

    // 新バージョンを作ると、サーバ側が増えて表示中のIDも変わる
    server.count = 4;
    rerender({ watch: "dc4" });

    await waitFor(() => expect(result.current.deckcodes).toHaveLength(4));
  });

  it("開いた直後は一覧を1回だけ取る", async () => {
    const server = stubFetch(3);
    const { result } = renderHook(() => useDeckCodes("deck1", "dc3"), { wrapper });

    await waitFor(() => expect(result.current.deckcodes).toHaveLength(3));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(server.calls).toHaveLength(1);
  });

  it("デッキと表示中のバージョンが同時に決まったときも、1回だけ取る", async () => {
    const server = stubFetch(3);
    const { result, rerender } = renderHook(
      ({ deckId, watch }: { deckId: string | null; watch: string | null }) =>
        useDeckCodes(deckId, watch),
      { wrapper, initialProps: { deckId: null, watch: null } as { deckId: string | null; watch: string | null } },
    );

    // デッキ本体が届いた(デッキIDと最新バージョンが同じ描画で入る)
    rerender({ deckId: "deck1", watch: "dc3" });

    await waitFor(() => expect(result.current.deckcodes).toHaveLength(3));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(server.calls).toHaveLength(1);
  });

  it("バージョンが無かったデッキに最初のバージョンを作ると取り直す", async () => {
    const server = stubFetch(0);
    const { result, rerender } = renderHook(
      ({ watch }: { watch: string | null }) => useDeckCodes("deck1", watch),
      { wrapper, initialProps: { watch: null } as { watch: string | null } },
    );

    await waitFor(() => expect(result.current.deckcodes).toHaveLength(0));

    server.count = 1;
    rerender({ watch: "dc1" });

    await waitFor(() => expect(result.current.deckcodes).toHaveLength(1));
  });

  /*
   * 表示中でないバージョンを削除したときは、表示中のIDが変わらないので
   * useDeckCodes 自身の取り直しは働かない。件数が古いまま残らないよう、
   * 削除した側から useRevalidateDeckCodes を呼んで揃える。
   */
  it("表示中のIDが変わらなくても、取り直しを呼べば件数が更新される", async () => {
    const server = stubFetch(3);
    const { result } = renderHook(
      () => ({
        codes: useDeckCodes("deck1", "dc3"),
        revalidate: useRevalidateDeckCodes(),
      }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.codes.deckcodes).toHaveLength(3));

    // 表示中(dc3)ではないバージョンを削除した状況。表示中のIDは変わらない
    server.count = 2;

    await act(async () => {
      await result.current.revalidate("deck1");
    });

    await waitFor(() => expect(result.current.codes.deckcodes).toHaveLength(2));
  });

  it("取り直しはデッキIDが無ければ何もしない", async () => {
    const server = stubFetch(3);
    const { result } = renderHook(() => useRevalidateDeckCodes(), { wrapper });

    await act(async () => {
      await result.current(null);
      await result.current(undefined);
    });

    expect(server.calls).toHaveLength(0);
  });

  it("deckCodesKey は同じデッキで同じ鍵を返す", () => {
    expect(deckCodesKey("deck1")).toBe(deckCodesKey("deck1"));
    expect(deckCodesKey("deck1")).not.toBe(deckCodesKey("deck2"));
  });
});

describe("useAddDeckCodeToCache", () => {
  it("取り直しの応答を待たずに、作ったバージョンが一覧の先頭に入る", async () => {
    stubFetch(2);
    const { result } = renderHook(
      () => ({ list: useDeckCodes("deck1", null), add: useAddDeckCodeToCache() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.deckcodes).toHaveLength(2));

    // 取り直しの応答を止めておく。届く前に新しいバージョンが見えていること
    let release: () => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise((resolve) => {
            release = () =>
              resolve({ ok: true, json: async () => makeDeckCodes(3) } as Response);
          }),
      ),
    );

    const created = {
      id: "dc3",
      pokemon_sprites: [{ id: "0006", position: 1 }],
    } as DeckCodeType;
    act(() => {
      void result.current.add("deck1", created);
    });

    await waitFor(() => expect(result.current.list.deckcodes?.[0]).toEqual(created));
    expect(result.current.list.deckcodes).toHaveLength(3);

    // 取り直しが届いたらサーバの一覧に置き換わる(同じバージョンを二重に持たない)
    await act(async () => {
      release();
    });
    await waitFor(() =>
      expect(result.current.list.deckcodes?.map((dc) => dc.id)).toEqual(["dc3", "dc2", "dc1"]),
    );
  });

  it("キャッシュが無いデッキには足さず、デッキIDが無ければ何もしない", async () => {
    const server = stubFetch(2);
    const { result } = renderHook(() => useAddDeckCodeToCache(), { wrapper });

    await act(async () => {
      await result.current(null, { id: "dc3" } as DeckCodeType);
    });
    expect(server.calls).toHaveLength(0);

    // 一覧を出している部品が無ければ取り直しも走らない(次に開いたときの取得に任せる)
    await act(async () => {
      await result.current("deck1", { id: "dc3" } as DeckCodeType);
    });
    expect(server.calls).toHaveLength(0);
  });
});

describe("getDeckCodeVersionNumber", () => {
  it("降順の一覧から、古い順の通し番号を返す", () => {
    const deckcodes = makeDeckCodes(3); // dc3(新), dc2, dc1(古)

    expect(getDeckCodeVersionNumber(deckcodes, "dc1")).toBe(1);
    expect(getDeckCodeVersionNumber(deckcodes, "dc3")).toBe(3);
  });

  it("未取得・対象なし・想定外の応答では null を返す", () => {
    expect(getDeckCodeVersionNumber(undefined, "dc1")).toBeNull();
    expect(getDeckCodeVersionNumber(makeDeckCodes(3), "missing")).toBeNull();
    expect(getDeckCodeVersionNumber(makeDeckCodes(3), null)).toBeNull();
  });
});

describe("useDeckCodes: サーバの描画で取った一覧", () => {
  it("いま取られたものなら、最初の描画から出し、取り直さない", async () => {
    const server = stubFetch(5);
    const initial = makeDeckCodes(2);
    const { result } = renderHook(() => useDeckCodes("deck1", "dc2", initial, true), { wrapper });

    expect(result.current.deckcodes).toEqual(initial);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(server.calls).toHaveLength(0);
  });

  it("戻る操作で使い回されたものなら、先に出して裏で取り直す", async () => {
    stubFetch(5);
    const initial = makeDeckCodes(2);
    const { result } = renderHook(() => useDeckCodes("deck1", "dc2", initial, false), { wrapper });

    expect(result.current.deckcodes).toHaveLength(2);
    await waitFor(() => expect(result.current.deckcodes).toHaveLength(5));
  });

  it("サーバで取れなかったときは、今までどおり取りに行く", async () => {
    stubFetch(3);
    const { result } = renderHook(() => useDeckCodes("deck1", "dc3", null, true), { wrapper });

    expect(result.current.deckcodes).toBeUndefined();
    await waitFor(() => expect(result.current.deckcodes).toHaveLength(3));
  });

  it("取り直さなくても、バージョンを作ったら取り直す", async () => {
    const server = stubFetch(3);
    const initial = makeDeckCodes(2);
    const { result, rerender } = renderHook(
      ({ watch }) => useDeckCodes("deck1", watch, initial, true),
      { wrapper, initialProps: { watch: "dc2" } },
    );
    rerender({ watch: "dc3" });

    await waitFor(() => expect(result.current.deckcodes).toHaveLength(3));
    expect(server.calls).toHaveLength(1);
  });
});
