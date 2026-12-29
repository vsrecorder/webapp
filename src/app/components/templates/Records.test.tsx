// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LIST_FILTER_COUNT_STALE } from "@app/components/molecules/ListFilter/listFilterChipLayout";
import TemplateRecords from "@app/components/templates/Records";

import { RecordGetResponseType } from "@app/types/record";
import { EMPTY_RECORD_LIST_FILTER } from "@app/utils/recordListFilter";

/*
 * 記録一覧の絞り込みの状態の持ち方。
 *
 * - 条件を変えると URL のクエリを書き換える(タブなど他のクエリは残す。履歴は積まない)
 * - 条件を変えると一覧を作り直す(読み込んだページを持ち越さない)
 * - サーバで取った1ページ目は、サーバが取ったときと同じ条件の一覧にだけ渡す
 */

// jsdom は ResizeObserver を持たない(HeroUI の Tabs が使う)
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

// いまの URL のクエリを返す(Next の useSearchParams の代わり)
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

/*
 * シートを閉じ終えるのを待つ処理(navigateAfterModalClose)。ふだんはその場で進める。
 * holdApply を立てたテストだけ、渡された処理を溜めて、あとから自分で呼ぶ
 * (待ちの間にタブを切り替える・画面が外れる、を再現する)。
 */
const pendingApplies: Array<() => void> = [];
let holdApply = false;
vi.mock("@app/utils/modalHistory", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/modalHistory")>()),
  navigateAfterModalClose: (navigate: () => void) => {
    if (holdApply) pendingApplies.push(navigate);
    else navigate();
  },
}));

// 一覧そのものは取りに行かせず、受け取った値だけを出す
const mounts: string[] = [];
// タブごとの一覧から、件数を通知する(テストから呼ぶ)
const reportTotals: Record<string, (totalCount: number | null) => void> = {};
vi.mock("@app/components/organisms/Record/Records", async () => {
  const { useEffect } = await import("react");
  return {
    default: function RecordsStub(props: {
      event_type: string;
      filter?: { q: string };
      initialPage?: unknown;
      onClearFilter?: () => void;
      onShowAllTab?: () => void;
      onTotalCountChange?: (totalCount: number | null, eventType: string) => void;
    }) {
      useEffect(() => {
        mounts.push(`${props.event_type}:${props.filter?.q ?? ""}`);
      }, [props.event_type, props.filter?.q]);
      useEffect(() => {
        reportTotals[props.event_type] = (totalCount) => props.onTotalCountChange?.(totalCount, props.event_type);
      });
      return (
        <div data-testid={`records-${props.event_type}`}>
          <span>{`q=${props.filter?.q ?? ""}`}</span>
          <span>{props.initialPage ? "initial" : "no-initial"}</span>
          <button type="button" onClick={props.onClearFilter}>
            一覧の条件をクリア
          </button>
          {props.onShowAllTab && (
            <button type="button" onClick={props.onShowAllTab}>
              一覧のすべてを見る
            </button>
          )}
        </div>
      );
    },
  };
});

vi.mock("@app/components/atoms/Floating/ScrollUpFloating", () => ({ default: () => null }));
vi.mock("@app/components/atoms/Floating/CreateRecordFloating", () => ({ default: () => null }));
vi.mock("@app/components/atoms/Floating/FloatingButtonClearance", () => ({ default: () => null }));
vi.mock("@app/components/organisms/Record/Filter/useRecordListFilterOptions", () => ({
  useRecordListFilterOptions: () => ({
    monthOptions: [],
    yearOptions: [],
    environmentOptions: [],
    seasonOptions: [],
    currentSeason: "",
    markOptions: [],
    currentMark: "",
    deckOptions: [],
    deckNames: new Map(),
    isDecksLoading: false,
    tagOptions: [],
  }),
}));

const initial = { records: [], limit: 10, offset: 0 } as unknown as RecordGetResponseType;

beforeEach(() => {
  mounts.length = 0;
  pendingApplies.length = 0;
  holdApply = false;
  window.history.replaceState(null, "", "/records?q=%E5%B9%95%E5%BC%B5&utm_source=x");
  window.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  document.cookie = "recordsSelectedTab=; path=/; max-age=0";
});

describe("TemplateRecords の最初のタブ", () => {
  const selectedTab = () => document.querySelector("[role=tab][aria-selected=true]")?.textContent;
  const page = (tab: "all" | "official") => (
    <TemplateRecords
      initial={initial}
      initialTab={tab}
      initialFilter={EMPTY_RECORD_LIST_FILTER}
      userId="u"
    />
  );

  beforeEach(() => window.history.replaceState(null, "", "/records"));

  it("使い回された古い描画で開いても、いま選んでいるタブを出す", () => {
    document.cookie = "recordsSelectedTab=official; path=/";
    render(page("all"));

    expect(selectedTab()).toBe("公式イベント");
    expect(screen.queryByTestId("records-all")).toBeNull();
    // サーバの1ページ目は「すべて」のぶんなので渡さない
    expect(screen.getByTestId("records-official").textContent).toContain("no-initial");
    // 使い回された「すべて」が空でも、今も空とは限らないので絞り込みバーは出す
    expect(screen.getByRole("button", { name: /絞り込み/ })).toBeTruthy();
  });

  it("サーバのタブと同じなら、サーバの1ページ目をそのまま使う", () => {
    document.cookie = "recordsSelectedTab=official; path=/";
    render(page("official"));

    expect(screen.getByTestId("records-official").textContent).not.toContain("no-initial");
  });

  it("ハイドレーションではサーバ描画と同じタブから始め、食い違わない", async () => {
    document.cookie = "recordsSelectedTab=official; path=/";
    const root = document.createElement("div");
    document.body.append(root);
    root.innerHTML = renderToString(page("official"));

    const onRecoverableError = vi.fn();
    const app = await act(async () => hydrateRoot(root, page("official"), { onRecoverableError }));

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(selectedTab()).toBe("公式イベント");
    await act(async () => app.unmount());
    root.remove();
  });
});

// 絞り込んで0件の種別のタブに出す案内(「すべて」のタブには◯件あります)からの切り替え
describe("TemplateRecords の「すべて」のタブへの切り替え", () => {
  const selectedTab = () => document.querySelector("[role=tab][aria-selected=true]")?.textContent;
  const page = (tab: "all" | "official") => (
    <TemplateRecords
      initial={initial}
      initialTab={tab}
      initialFilter={{ ...EMPTY_RECORD_LIST_FILTER, q: "幕張" }}
      userId="u"
    />
  );

  it("種別のタブの一覧から呼ぶと「すべて」に切り替わり、条件はそのまま、選んだタブも覚える", () => {
    document.cookie = "recordsSelectedTab=official; path=/";
    render(page("official"));
    expect(selectedTab()).toBe("公式イベント");

    fireEvent.click(screen.getByRole("button", { name: "一覧のすべてを見る" }));

    expect(selectedTab()).toBe("すべて");
    expect(screen.getByTestId("records-all").textContent).toContain("q=幕張");
    expect(window.location.search).toContain("q=");
    expect(document.cookie).toContain("recordsSelectedTab=all");
  });

  it("「すべて」のタブの一覧には、切り替えを渡さない(案内を出さない)", () => {
    render(page("all"));

    expect(screen.queryByRole("button", { name: "一覧のすべてを見る" })).toBeNull();
  });
});

describe("TemplateRecords の絞り込み", () => {
  it("条件を外すと URL を書き換え、一覧を作り直す。サーバの1ページ目はもう渡さない", () => {
    const historyLength = window.history.length;
    render(
      <TemplateRecords
        initial={initial}
        initialTab="all"
        initialFilter={{ ...EMPTY_RECORD_LIST_FILTER, q: "幕張" }}
        userId="user-1"
      />,
    );

    const list = screen.getByTestId("records-all");
    expect(list.textContent).toContain("q=幕張");
    // サーバが同じ条件で取った1ページ目を使う
    expect(list.textContent).toContain("initial");

    fireEvent.click(screen.getByRole("button", { name: "「幕張」の条件を外す" }));

    expect(window.location.search).toBe("?utm_source=x");
    expect(window.history.length).toBe(historyLength);
    const after = screen.getByTestId("records-all");
    expect(after.textContent).toContain("q=");
    expect(after.textContent).not.toContain("幕張");
    expect(after.textContent).toContain("no-initial");
    expect(mounts).toEqual(["all:幕張", "all:"]);
  });

  it("絞り込み中の空状態の「条件をクリア」でも条件を外す", () => {
    render(
      <TemplateRecords
        initial={initial}
        initialTab="all"
        initialFilter={{ ...EMPTY_RECORD_LIST_FILTER, q: "幕張" }}
        userId="user-1"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "一覧の条件をクリア" }));

    expect(window.location.search).toBe("?utm_source=x");
    expect(screen.queryByRole("button", { name: /の条件を外す$/ })).toBeNull();
  });

  it("条件は props ではなく URL から始める(条件を変えて詳細へ進み、戻ったとき)", () => {
    // 戻ると Next は最初に描いたとき(条件なし)の props を使い回すことがある。URL は新しい条件
    window.history.replaceState(null, "", "/records?type=4");
    render(<TemplateRecords initial={initial} initialTab="all" initialFilter={EMPTY_RECORD_LIST_FILTER} userId="user-1" />);

    expect(screen.getByRole("button", { name: "ジムイベントの条件を外す" })).toBeTruthy();
    // サーバの1ページ目は条件なしの一覧なので使わない(取り直す)
    expect(screen.getByTestId("records-all").textContent).toContain("no-initial");
  });

  it("記録が1件も無い人には、最初の描画から絞り込みバーを出さない", () => {
    window.history.replaceState(null, "", "/records");
    render(<TemplateRecords initial={initial} initialTab="all" userId="user-1" />);

    expect(screen.queryByRole("button", { name: "絞り込み" })).toBeNull();
  });

  it("条件を変えたあとに開いたタブも、その条件で取る", () => {
    window.history.replaceState(null, "", "/records");
    // 続きがある(記録がある)人として描く
    const withRecords = { ...initial, has_next: true } as RecordGetResponseType;
    cleanup();
    render(<TemplateRecords initial={withRecords} initialTab="all" userId="user-1" />);
    mounts.length = 0;


    // 条件なしで開き、シートから条件を入れる
    fireEvent.click(screen.getByRole("button", { name: "絞り込み" }));
    fireEvent.change(screen.getByRole("textbox", { name: "キーワード" }), { target: { value: "シティ" } });
    fireEvent.click(screen.getByRole("button", { name: "この条件で表示" }));

    expect(new URLSearchParams(window.location.search).get("q")).toBe("シティ");

    fireEvent.click(screen.getByRole("tab", { name: "公式イベント", hidden: true }));
    expect(screen.getByTestId("records-official").textContent).toContain("q=シティ");
    expect(screen.getByTestId("records-official").textContent).toContain("no-initial");
  });
  it("この画面のまま URL の条件だけが変わったら、一覧の条件を URL に合わせ直す", () => {
    const view = render(
      <TemplateRecords
        initial={initial}
        initialTab="all"
        initialFilter={{ ...EMPTY_RECORD_LIST_FILTER, q: "幕張" }}
        userId="user-1"
      />,
    );
    expect(screen.getByTestId("records-all").textContent).toContain("q=幕張");

    // 下部ナビの「記録一覧」を押した(/records へ進んだ)。Next は部品を作り直さず、props と URL だけが変わる
    window.history.pushState(null, "", "/records");
    view.rerender(<TemplateRecords initial={initial} initialTab="all" initialFilter={EMPTY_RECORD_LIST_FILTER} userId="user-1" />);

    expect(screen.queryByRole("button", { name: /の条件を外す$/ })).toBeNull();
    const list = screen.getByTestId("records-all");
    expect(list.textContent).not.toContain("幕張");
    // サーバが条件なしで取り直した1ページ目を使う
    expect(list.textContent).toContain("initial");
    expect(mounts).toEqual(["all:幕張", "all:"]);

    // 「戻る」で前の条件の URL に戻ったときも合わせる
    window.history.replaceState(null, "", "/records?type=4");
    view.rerender(<TemplateRecords initial={initial} initialTab="all" initialFilter={EMPTY_RECORD_LIST_FILTER} userId="user-1" />);

    expect(screen.getByRole("button", { name: "ジムイベントの条件を外す" })).toBeTruthy();
    expect(screen.getByTestId("records-all").textContent).toContain("no-initial");
  });

  it("シートを閉じ終えるのを待つ間にタブを切り替えても、選んでいるタブの一覧を出す", () => {
    window.history.replaceState(null, "", "/records");
    const withRecords = { ...initial, has_next: true } as RecordGetResponseType;
    render(<TemplateRecords initial={withRecords} initialTab="all" userId="user-1" />);

    holdApply = true;
    fireEvent.click(screen.getByRole("button", { name: "絞り込み" }));
    fireEvent.change(screen.getByRole("textbox", { name: "キーワード" }), { target: { value: "シティ" } });
    fireEvent.click(screen.getByRole("button", { name: "この条件で表示" }));
    expect(pendingApplies).toHaveLength(1);

    // 条件が反映される前にタブを切り替える
    fireEvent.click(screen.getByRole("tab", { name: "公式イベント", hidden: true }));
    act(() => pendingApplies[0]());

    expect(screen.getByTestId("records-official").textContent).toContain("q=シティ");
    // 見ていないタブはマウントしない(取り直しを走らせない)
    expect(screen.queryByTestId("records-all")).toBeNull();
  });

  it("シートを閉じ終えるのを待つ間に画面が外れたら、URL を書き換えない", () => {
    window.history.replaceState(null, "", "/records");
    const withRecords = { ...initial, has_next: true } as RecordGetResponseType;
    const view = render(<TemplateRecords initial={withRecords} initialTab="all" userId="user-1" />);

    holdApply = true;
    fireEvent.click(screen.getByRole("button", { name: "絞り込み" }));
    fireEvent.change(screen.getByRole("textbox", { name: "キーワード" }), { target: { value: "シティ" } });
    fireEvent.click(screen.getByRole("button", { name: "この条件で表示" }));
    expect(pendingApplies).toHaveLength(1);

    // ほかのページへ移った
    view.unmount();
    window.history.replaceState(null, "", "/decks");
    pendingApplies[0]();

    expect(window.location.pathname + window.location.search).toBe("/decks");
  });
});

/*
 * 件数。各タブの一覧が通知した件数を「絞り込み」の右に出す。読み込み中は前の件数を薄く出す。
 */
describe("TemplateRecords の件数", () => {
  const show = (page: RecordGetResponseType = initial) =>
    render(
      <TemplateRecords
        initial={page}
        initialTab="all"
        initialFilter={{ ...EMPTY_RECORD_LIST_FILTER, q: "幕張" }}
        userId="user-1"
      />,
    );
  const status = () => screen.queryByRole("status");

  it("サーバの1ページ目に件数があれば、最初から出す", () => {
    show({ ...initial, total_count: 7 });

    expect(status()?.textContent).toBe("7件");
    expect(status()?.className).not.toContain(LIST_FILTER_COUNT_STALE);
  });

  it("件数を返さない上流では出さない", () => {
    show();
    act(() => reportTotals.all(null));

    expect(status()).toBeNull();
  });

  it("一覧が通知した件数を出す", () => {
    show();
    act(() => reportTotals.all(12));

    expect(status()?.textContent).toBe("12件");
  });

  it("条件を変えて読み込み直す間は前の件数を残し、取れたら新しい件数にする", () => {
    show({ ...initial, total_count: 7 });

    fireEvent.click(screen.getByRole("button", { name: "「幕張」の条件を外す" }));
    expect(status()?.textContent).toBe("7件");
    expect(status()?.className).toContain(LIST_FILTER_COUNT_STALE);

    act(() => reportTotals.all(40));
    expect(status()?.textContent).toBe("40件");
    expect(status()?.className).not.toContain(LIST_FILTER_COUNT_STALE);
  });

  it("タブごとの件数を出す(戻ったタブは、取り直さずに前の件数を出す)", () => {
    show({ ...initial, total_count: 7 });

    fireEvent.click(screen.getByRole("tab", { name: "公式イベント" }));
    // まだ読み込み中のタブでは、前のタブの件数を薄く出す
    expect(status()?.textContent).toBe("7件");
    expect(status()?.className).toContain(LIST_FILTER_COUNT_STALE);

    act(() => reportTotals.official(3));
    expect(status()?.textContent).toBe("3件");
    expect(status()?.className).not.toContain(LIST_FILTER_COUNT_STALE);

    fireEvent.click(screen.getByRole("tab", { name: "すべて" }));
    expect(status()?.textContent).toBe("7件");
    expect(status()?.className).not.toContain(LIST_FILTER_COUNT_STALE);
  });
});
