// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Records from "@app/components/organisms/Record/Records";

import { EMPTY_RECORD_LIST_FILTER } from "@app/utils/recordListFilter";

/*
 * 種別のタブで絞り込んで1件も無いとき、「すべて」のタブに当たる記録があれば、そちらへ移る案内を出す。
 *
 * 条件は全タブに共通で効くので、「このタブには無いが、ほかの種別にはある」ことがある。
 * 件数は軽い要求(count_only=1)で確かめる。確かめるのは、案内を出せる場面だけ
 * (絞り込んでいない0件・「すべて」のタブ・見えていないタブ・切り替え先を渡されていない一覧では、要求を送らない)。
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/records",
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

const FILTER = { ...EMPTY_RECORD_LIST_FILTER, q: "リザードン" };

// 一覧は0件、件数だけの要求(count_only=1)には countBody を返す
const stubFetch = (countBody: unknown, countStatus = 200) => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("count_only=1")) {
      return new Response(JSON.stringify(countBody), { status: countStatus });
    }
    return new Response(JSON.stringify({ records: [], has_next: false, details: {}, total_count: 0 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const countCalls = (fetchMock: ReturnType<typeof stubFetch>) =>
  fetchMock.mock.calls.map(([input]) => String(input)).filter((url) => url.includes("count_only=1"));

const renderRecords = (props: Partial<Parameters<typeof Records>[0]> = {}) => {
  const onShowAllTab = vi.fn();
  const onClearFilter = vi.fn();
  render(
    <Records
      event_type="official"
      deck_id=""
      filter={FILTER}
      onClearFilter={onClearFilter}
      onShowAllTab={onShowAllTab}
      {...props}
    />,
  );
  return { onShowAllTab, onClearFilter };
};

describe("絞り込んで0件のタブから「すべて」のタブへの案内", () => {
  it("「すべて」に当たる記録があれば、件数とボタンを出す。押すと切り替えを呼ぶ", async () => {
    const fetchMock = stubFetch({ total_count: 1234 });
    const { onShowAllTab } = renderRecords();

    expect(await screen.findByText("1,234件")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "すべてを見る" }));
    await waitFor(() => expect(onShowAllTab).toHaveBeenCalledTimes(1));

    // 「すべて」のタブを、同じ条件で数える(1回だけ)
    const calls = countCalls(fetchMock);
    expect(calls).toHaveLength(1);
    const params = new URL(calls[0], "http://localhost").searchParams;
    expect(params.get("event_type")).toBe("all");
    expect(params.get("q")).toBe("リザードン");
  });

  it("デッキの記録一覧では、そのデッキの記録だけを数える", async () => {
    const fetchMock = stubFetch({ total_count: 2 });
    renderRecords({ deck_id: "01KDECK0000000000000000002", nestedInModal: true });

    expect(await screen.findByText("2件")).toBeTruthy();
    const params = new URL(countCalls(fetchMock)[0], "http://localhost").searchParams;
    expect(params.get("deck_id")).toBe("01KDECK0000000000000000002");
  });

  it("「すべて」にも無ければ、案内を出さない(「条件をクリア」だけ)", async () => {
    const fetchMock = stubFetch({ total_count: 0 });
    renderRecords();

    await waitFor(() => expect(countCalls(fetchMock)).toHaveLength(1));
    await act(async () => {});
    expect(screen.getByRole("button", { name: "条件をクリア" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "すべてを見る" })).toBeNull();
  });

  it("件数を返さない上流・取得の失敗では、案内を出さない", async () => {
    const noCount = stubFetch({});
    renderRecords();
    await waitFor(() => expect(countCalls(noCount)).toHaveLength(1));
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "すべてを見る" })).toBeNull();
    cleanup();

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = stubFetch("error", 500);
    renderRecords();
    await waitFor(() => expect(countCalls(failed)).toHaveLength(1));
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "すべてを見る" })).toBeNull();
    expect(screen.getByRole("button", { name: "条件をクリア" })).toBeTruthy();
    errorSpy.mockRestore();
  });

  it.each([
    ["「すべて」のタブ", { event_type: "all" }],
    ["絞り込んでいない一覧", { filter: EMPTY_RECORD_LIST_FILTER }],
    ["見えていないタブ", { isActive: false }],
    ["切り替え先を渡されていない一覧", { onShowAllTab: undefined }],
  ])("%sでは、件数を確かめない", async (_name, props) => {
    const fetchMock = stubFetch({ total_count: 5 });
    renderRecords(props as Partial<Parameters<typeof Records>[0]>);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    await act(async () => {});
    expect(countCalls(fetchMock)).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "すべてを見る" })).toBeNull();
  });

  it("条件を変えたら、前の条件で数えた件数を出さずに数え直す", async () => {
    let total = 7;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("count_only=1")) return new Response(JSON.stringify({ total_count: total }));
      return new Response(JSON.stringify({ records: [], has_next: false, details: {}, total_count: 0 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(
      <Records event_type="official" deck_id="" filter={FILTER} onShowAllTab={() => {}} />,
    );
    expect(await screen.findByText("7件")).toBeTruthy();

    total = 0;
    rerender(
      <Records
        event_type="official"
        deck_id=""
        filter={{ ...EMPTY_RECORD_LIST_FILTER, q: "ミュウ" }}
        onShowAllTab={() => {}}
      />,
    );
    await waitFor(() => {
      const last = fetchMock.mock.calls.map(([input]) => String(input)).filter((u) => u.includes("count_only=1"));
      expect(new URL(last[last.length - 1], "http://localhost").searchParams.get("q")).toBe("ミュウ");
    });
    await act(async () => {});
    expect(screen.queryByText("7件")).toBeNull();
    expect(screen.queryByRole("button", { name: "すべてを見る" })).toBeNull();
  });
});
