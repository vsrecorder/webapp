// @vitest-environment jsdom
import { ReactNode } from "react";

import { renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useRecordListFilterOptions } from "@app/components/organisms/Record/Filter/useRecordListFilterOptions";

const wrapper = ({ children }: { children: ReactNode }) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useRecordListFilterOptions の使用デッキ", () => {
  it("選べるデッキ(/api/decks/selectable)から、利用中かどうかとスプライトつきの候補を新しい順に作る", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url !== "/api/decks/selectable") throw new Error("unexpected " + url);
      return new Response(
        JSON.stringify([
          { id: "01KDECK0000000000000000001", name: "ドラパルトex", archived: true, pokemon_sprites: [] },
          // 記録の無いデッキ・対戦を入れていない記録のデッキも、API が返せば候補に出る
          { id: "01KDECK0000000000000000002", name: "サーナイトex", archived: false, pokemon_sprites: [{ id: "0282", position: 1 }] },
        ]),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    // シートを開く前(チップの名前だけ要る)
    const { result } = renderHook(
      () => useRecordListFilterOptions({ userId: "u1", enabled: false, needDecks: true }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.deckOptions).toHaveLength(2));
    expect(result.current.deckOptions).toEqual([
      { id: "01KDECK0000000000000000002", name: "サーナイトex", archived: false, sprites: [{ id: "0282", position: 1 }] },
      { id: "01KDECK0000000000000000001", name: "ドラパルトex", archived: true, sprites: [] },
    ]);
    expect(result.current.deckNames.get("01KDECK0000000000000000001")).toBe("ドラパルトex");
    expect(result.current.isDecksLoading).toBe(false);
    // 使用状況(deck-usage)やデッキ一覧(/api/decks/all)は取らない
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/decks/selectable"]);
  });

  it("要らないときは取らない", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useRecordListFilterOptions({ userId: "u1", enabled: false }), { wrapper });

    expect(result.current.deckOptions).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("デッキが決まっている一覧(deckId)では使用デッキの候補を取らず、年月はそのデッキの記録から作る", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      new Response(url.includes("oldest-record-event-date") ? "null" : "[]"),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderHook(
      () => useRecordListFilterOptions({ userId: "u1", enabled: true, deckId: "01KDECK0000000000000000009" }),
      { wrapper },
    );

    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
        "/api/users/u1/oldest-record-event-date?deck_id=01KDECK0000000000000000009",
      ),
    );
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain("/api/decks/selectable");
  });
});

