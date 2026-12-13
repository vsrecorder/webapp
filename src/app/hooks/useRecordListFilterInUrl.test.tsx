// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRecordListFilterInUrl } from "@app/hooks/useRecordListFilterInUrl";

import { EMPTY_RECORD_LIST_FILTER } from "@app/utils/recordListFilter";

/*
 * 絞り込みの条件を URL に持つ処理のうち、呼び出し側ごとに違うところ。
 * (URL の書き換え・URL からの合わせ直し・待ちの間に画面が外れた場合は、記録一覧ページと
 *  デッキの詳細ページのテストで確かめている: templates/Records.test・DeckRecordsSection.test)
 */

// いまの URL のクエリを返す(Next の useSearchParams の代わり)
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

beforeEach(() => {
  window.history.replaceState(null, "", "/records");
});

afterEach(() => {
  cleanup();
});

describe("useRecordListFilterInUrl", () => {
  it("条件を変えたら onApplied を呼ぶ。同じ条件なら呼ばず、URL も書かない", () => {
    const onApplied = vi.fn();
    const replaceState = vi.spyOn(window.history, "replaceState");
    const { result } = renderHook(() => useRecordListFilterInUrl({ onApplied }));

    act(() => result.current.applyFilter({ ...EMPTY_RECORD_LIST_FILTER, q: "幕張" }));
    expect(onApplied).toHaveBeenCalledTimes(1);
    expect(result.current.filter.q).toBe("幕張");
    expect(new URLSearchParams(window.location.search).get("q")).toBe("幕張");

    replaceState.mockClear();
    act(() => result.current.applyFilter({ ...EMPTY_RECORD_LIST_FILTER, q: "幕張" }));
    expect(onApplied).toHaveBeenCalledTimes(1);
    expect(replaceState).not.toHaveBeenCalled();
    replaceState.mockRestore();
  });

  it("使用デッキの条件は、ふつうは読み書きする(記録一覧ページ)", () => {
    window.history.replaceState(null, "", "/records?deck=01KDECK0000000000000000001&decks=inuse");
    const { result } = renderHook(() => useRecordListFilterInUrl());

    expect(result.current.filter.deck).toBe("01KDECK0000000000000000001");
    expect(result.current.filter.decks).toBe("inuse");
  });

  it("fixedDeck では、使用デッキの条件を読まず、渡されても書かない(デッキの詳細ページ)", () => {
    window.history.replaceState(null, "", "/decks/d0?deck=01KDECK0000000000000000001&decks=inuse&type=4");
    const { result } = renderHook(() => useRecordListFilterInUrl({ fixedDeck: true }));

    expect(result.current.filter.deck).toBe("");
    expect(result.current.filter.decks).toBe("");
    expect(result.current.filter.type).toBe("4");
    expect(result.current.filterKey).toBe("type=4");

    act(() => result.current.applyFilter({ ...EMPTY_RECORD_LIST_FILTER, deck: "01KDECK0000000000000000002", decks: "archived", q: "幕張" }));
    expect(result.current.filter.deck).toBe("");
    expect(result.current.filter.decks).toBe("");
    expect(window.location.search).toBe(`?q=${encodeURIComponent("幕張")}`);
  });

  it("URL を読めないときは、渡された条件から始める", async () => {
    vi.resetModules();
    vi.doMock("next/navigation", () => ({ useSearchParams: () => null }));
    const { useRecordListFilterInUrl: useHook } = await import("@app/hooks/useRecordListFilterInUrl");
    const { result } = renderHook(() => useHook({ initialFilter: { ...EMPTY_RECORD_LIST_FILTER, type: "4" } }));

    expect(result.current.filter.type).toBe("4");
    vi.doUnmock("next/navigation");
  });
});
