// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Records from "@app/components/organisms/Record/Records";

import { EMPTY_RECORD_LIST_FILTER } from "@app/utils/recordListFilter";

/*
 * 「記録があるか」の通知(onHasRecordsChange)。デッキの記録一覧モーダルが、絞り込みのバーの出し分けに使う。
 *
 * onEmptyChange は読み込み中も「空ではない」(false)を通知する。それを「記録がある」と読むと、
 * 記録の無いデッキでもバーが出てしまう(2026-12-13 に実際に起きた)。こちらは読み込み終えた結果だけを通知する。
 * カードを描く場合(記録がある)は依存が多いので、ここではカードを描かない場合だけ確かめる。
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

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderRecords = (props: Partial<Parameters<typeof Records>[0]> = {}) => {
  const onHasRecordsChange = vi.fn();
  const onEmptyChange = vi.fn();
  render(
    <Records
      event_type="all"
      deck_id="01KDECK0000000000000000002"
      nestedInModal
      onHasRecordsChange={onHasRecordsChange}
      onEmptyChange={onEmptyChange}
      {...props}
    />,
  );
  return { onHasRecordsChange, onEmptyChange };
};

describe("Records の onHasRecordsChange", () => {
  it("読み込み中は通知しない(onEmptyChange はこの間も「空ではない」を通知する)", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    const { onHasRecordsChange, onEmptyChange } = renderRecords();

    await act(async () => {});
    expect(onHasRecordsChange).not.toHaveBeenCalled();
    expect(onEmptyChange).toHaveBeenCalledWith(false);
  });

  it("読み込み終えて1件も無ければ「無い」を通知する", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ records: [], has_next: false, details: {} }))),
    );
    const { onHasRecordsChange } = renderRecords();

    await waitFor(() => expect(onHasRecordsChange).toHaveBeenCalledWith(false));
    expect(onHasRecordsChange).not.toHaveBeenCalledWith(true);
  });

  it("取得に失敗したときは通知しない", async () => {
    const fetchMock = vi.fn(async () => new Response("error", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const { onHasRecordsChange } = renderRecords();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    expect(onHasRecordsChange).not.toHaveBeenCalled();
  });

  it("絞り込み中は通知しない(絞り込んで0件なのは「記録が無い」ではない)", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ records: [], has_next: false, details: {} })),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { onHasRecordsChange } = renderRecords({ filter: { ...EMPTY_RECORD_LIST_FILTER, reg: "1" } });

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    expect(onHasRecordsChange).not.toHaveBeenCalled();
  });
});

describe("一覧の形を覚える(次に開くときの骨格用)", () => {
  const stubEmpty = () =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ records: [], has_next: false, details: {} }))),
    );
  const remembered = () => /recordListShape=([^;]*)/.exec(document.cookie)?.[1];

  afterEach(() => {
    document.cookie = "recordListShape=; path=/; max-age=0";
  });

  it("記録一覧ページ(remembersShape)では覚える", async () => {
    stubEmpty();
    renderRecords({ deck_id: "", remembersShape: true });
    await waitFor(() => expect(remembered()).toBe("e.e.e.e"));
  });

  // 覚えてしまうと、記録のある人の記録一覧で、0件の形の骨格が出る
  it("ほかの画面の一覧・絞り込み中の一覧は覚えない", async () => {
    stubEmpty();
    const other = renderRecords();
    await waitFor(() => expect(other.onHasRecordsChange).toHaveBeenCalledWith(false));
    expect(remembered()).toBeUndefined();
    cleanup();

    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ records: [], has_next: false, details: {} })),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderRecords({
      deck_id: "",
      remembersShape: true,
      filter: { ...EMPTY_RECORD_LIST_FILTER, reg: "1" },
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    expect(remembered()).toBeUndefined();
  });
});

/*
 * 件数の通知(onTotalCountChange)。絞り込みのバーの件数表示に使う。
 * 上流は先頭のページでだけ total_count を返す。読み込み終えるまでは「まだ分からない」(null)。
 */
describe("Records の onTotalCountChange", () => {
  const stub = (body: unknown) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body))));

  it("読み込み中は null、読み込み終えたら件数を通知する(event_type も添える)", async () => {
    stub({ records: [], has_next: false, details: {}, total_count: 0 });
    const onTotalCountChange = vi.fn();
    renderRecords({ onTotalCountChange });

    expect(onTotalCountChange).toHaveBeenLastCalledWith(null, "all");
    await waitFor(() => expect(onTotalCountChange).toHaveBeenLastCalledWith(0, "all"));
  });

  it("件数を返さない上流では null のまま", async () => {
    stub({ records: [], has_next: false, details: {} });
    const onTotalCountChange = vi.fn();
    const { onHasRecordsChange } = renderRecords({ onTotalCountChange });

    await waitFor(() => expect(onHasRecordsChange).toHaveBeenCalledWith(false));
    expect(onTotalCountChange).not.toHaveBeenCalledWith(expect.any(Number), expect.anything());
  });

  it("サーバで取った1ページ目の件数は、最初から通知する(裏の取り直しを待たない)", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    const onTotalCountChange = vi.fn();
    renderRecords({
      onTotalCountChange,
      event_type: "official",
      initialPage: { records: [], has_next: false, details: {}, total_count: 0 } as never,
    });

    await act(async () => {});
    expect(onTotalCountChange).toHaveBeenLastCalledWith(0, "official");
  });
});
