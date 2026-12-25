// @vitest-environment jsdom
import { ReactNode } from "react";

import { renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useDeckListFilterOptions } from "@app/components/organisms/Deck/Filter/useDeckListFilterOptions";

const wrapper = ({ children }: { children: ReactNode }) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
);

const TAGS = [
  { id: "01KTAG00000000000000000002", name: "大会用", preset_flg: false },
  { id: "01KTAG00000000000000000001", name: "プライムキャッチャー", preset_flg: true },
];

function stubFetch() {
  const fetchMock = vi.fn(async (url: string) => {
    if (url === "/api/decks/tags") return new Response(JSON.stringify(TAGS));
    return new Response(url.includes("oldest-record-event-date") ? "null" : "[]");
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, urls: () => fetchMock.mock.calls.map(([url]) => url) };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useDeckListFilterOptions", () => {
  it("要らないときは何も取らない", () => {
    const { fetchMock } = stubFetch();

    const { result } = renderHook(() => useDeckListFilterOptions({ userId: "u1", enabled: false }), { wrapper });

    expect(result.current.tagOptions).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("チップに名前を出すだけなら、その項目だけ取る", async () => {
    const { urls } = stubFetch();

    const { result } = renderHook(
      () => useDeckListFilterOptions({ userId: "u1", enabled: false, needTags: true }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.tagOptions).toHaveLength(2));
    // ACE SPEC(プリセット)を先に並べる
    expect(result.current.tagOptions.map((tag) => tag.name)).toEqual(["プライムキャッチャー", "大会用"]);
    expect(urls()).toEqual(["/api/decks/tags"]);
  });

  it("シートを開くと期間の選択肢とデッキのタグを取る。使用デッキと記録のタグは取らない", async () => {
    const { urls } = stubFetch();

    renderHook(() => useDeckListFilterOptions({ userId: "u1", enabled: true }), { wrapper });

    await waitFor(() =>
      expect(urls()).toEqual(
        expect.arrayContaining([
          "/api/decks/tags",
          "/api/environments",
          "/api/championship_series",
          "/api/standard_regulations",
          "/api/users/u1/oldest-record-event-date",
        ]),
      ),
    );
    expect(urls()).not.toContain("/api/decks/selectable");
    expect(urls().filter((url) => url.startsWith("/api/tags"))).toEqual([]);
  });

  it("シートを開き直すたびに、デッキのタグを取り直す(この画面でデッキのタグを変えられるため)", async () => {
    const { urls } = stubFetch();
    const tagFetches = () => urls().filter((url) => url === "/api/decks/tags").length;

    const { result, rerender } = renderHook(
      ({ enabled }) => useDeckListFilterOptions({ userId: "u1", enabled }),
      { wrapper, initialProps: { enabled: true } },
    );
    await waitFor(() => expect(result.current.tagOptions).toHaveLength(2));
    expect(tagFetches()).toBe(1);

    rerender({ enabled: false });
    rerender({ enabled: true });
    await waitFor(() => expect(tagFetches()).toBe(2));
  });
});
