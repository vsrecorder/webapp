// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useDeckListFilterInUrl } from "@app/hooks/useDeckListFilterInUrl";

import { EMPTY_DECK_LIST_FILTER } from "@app/utils/deckListFilter";

/*
 * デッキ一覧の絞り込みの条件を URL に持つ処理のうち、デッキ一覧に固有のところ
 * (URL の書き換えと URL からの合わせ直しそのものは useListFilterInUrl。記録一覧と共通で、
 *  templates/Records.test・templates/Decks.test で確かめている)。
 */

// いまの URL のクエリを返す(Next の useSearchParams の代わり)
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

beforeEach(() => {
  window.history.replaceState(null, "", "/decks");
});

afterEach(() => {
  cleanup();
});

describe("useDeckListFilterInUrl", () => {
  it("URL の条件から始める", () => {
    window.history.replaceState(null, "", "/decks?usage=unused&year=2026&utm_source=x");
    const { result } = renderHook(() => useDeckListFilterInUrl());

    expect(result.current.filter).toEqual({ ...EMPTY_DECK_LIST_FILTER, usage: "unused", year: "2026" });
    expect(result.current.filterKey).toBe("usage=unused&year=2026");
  });

  it("条件を変えたら URL を書き換えて onApplied を呼ぶ。条件以外のクエリは残し、履歴は積まない", () => {
    window.history.replaceState(null, "", "/decks?utm_source=x");
    const onApplied = vi.fn();
    const pushState = vi.spyOn(window.history, "pushState");
    const { result } = renderHook(() => useDeckListFilterInUrl({ onApplied }));

    act(() => result.current.applyFilter({ ...EMPTY_DECK_LIST_FILTER, usage: "used", q: "ボム" }));

    expect(onApplied).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe(`?utm_source=x&usage=used&q=${encodeURIComponent("ボム")}`);
    expect(pushState).not.toHaveBeenCalled();
    pushState.mockRestore();
  });

  it("期間だけを渡されたら「使った」にそろえて書く(期間は記録での使用の一部)", () => {
    const { result } = renderHook(() => useDeckListFilterInUrl());

    act(() => result.current.applyFilter({ ...EMPTY_DECK_LIST_FILTER, month: "2026-11" }));

    expect(result.current.filter).toEqual({ ...EMPTY_DECK_LIST_FILTER, usage: "used", month: "2026-11" });
    expect(window.location.search).toBe("?usage=used&month=2026-11");
  });

  it("clearFilter で条件をすべて外す", () => {
    window.history.replaceState(null, "", "/decks?usage=used&utm_source=x");
    const { result } = renderHook(() => useDeckListFilterInUrl());

    act(() => result.current.clearFilter());

    expect(result.current.filterKey).toBe("");
    expect(window.location.search).toBe("?utm_source=x");
  });
});
