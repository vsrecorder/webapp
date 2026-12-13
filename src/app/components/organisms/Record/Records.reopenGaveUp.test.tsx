// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Records from "@app/components/organisms/Record/Records";

/*
 * 詳細ページから戻ってモーダルを開き直す対象(reopenModalRecordId)が、一覧に無かったとき。
 *
 * 全件読んでも無ければ、フラグを捨てる。残すと、セッションが終わるまで、この後に開くどの一覧も
 * 対象を探して全ページを読みにいき、デッキの記録一覧モーダルは保存したタブ・条件を戻そうとする
 * (2026-12-13 に、ほかのデッキの記録一覧へ前のデッキのタブと条件が引き継がれるのを再現)。
 * 取得に失敗したとき(取り直せば現れ得る)と、件数を切った一覧(limit)では残す。
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/decks",
  useSearchParams: () => new URLSearchParams(),
}));

// jsdom は IntersectionObserver・ResizeObserver を持たない(追加読み込みの見張りなどが使う)
class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
globalThis.IntersectionObserver = NoopObserver as unknown as typeof IntersectionObserver;
globalThis.ResizeObserver = NoopObserver as unknown as typeof ResizeObserver;

const TARGET = "01KREC00000000000000000009";

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem("reopenModalRecordId", TARGET);
  sessionStorage.setItem("reopenModalEventType", "official");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderRecords = (props: Partial<Parameters<typeof Records>[0]> = {}) =>
  render(<Records event_type="all" deck_id="01KDECK0000000000000000002" nestedInModal {...props} />);

const emptyList = () =>
  vi.fn(async () => new Response(JSON.stringify({ records: [], has_next: false, details: {} })));

describe("Records の再開の対象が一覧に無いとき", () => {
  it("全件読んでも無ければ、再開のフラグを捨てる", async () => {
    const fetchMock = emptyList();
    vi.stubGlobal("fetch", fetchMock);
    renderRecords();

    await waitFor(() => expect(sessionStorage.getItem("reopenModalRecordId")).toBeNull());
    expect(sessionStorage.getItem("reopenModalEventType")).toBeNull();
    expect(fetchMock).toHaveBeenCalled();
  });

  it("取得に失敗したときは残す(取り直せば現れ得る)", async () => {
    const fetchMock = vi.fn(async () => new Response("error", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    renderRecords();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    expect(sessionStorage.getItem("reopenModalRecordId")).toBe(TARGET);
  });

  it("件数を切った一覧(limit)では残す(対象が切った先にあり得る)", async () => {
    const fetchMock = emptyList();
    vi.stubGlobal("fetch", fetchMock);
    renderRecords({ limit: 5 });

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    expect(sessionStorage.getItem("reopenModalRecordId")).toBe(TARGET);
  });

  it("再開の対象でない一覧(見ていないタブ)では残す", async () => {
    const fetchMock = emptyList();
    vi.stubGlobal("fetch", fetchMock);
    renderRecords({ isActive: false });

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    expect(sessionStorage.getItem("reopenModalRecordId")).toBe(TARGET);
  });
});
