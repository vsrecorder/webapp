// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DeckRecordsSection from "@app/components/organisms/Deck/DeckRecordsSection";

/*
 * デッキの詳細ページの記録一覧の絞り込み。
 *
 * - 条件は URL のクエリに持つ(詳細から戻ったとき・リロードしたときに同じ条件の一覧になる)
 * - 条件は全タブに共通。条件・タブを変えると一覧を作り直す
 * - 使用デッキはこのデッキに決まっているので、URL に使用デッキの条件があっても使わない
 * - 記録の無いデッキには絞り込みのバーを出さない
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

// シートを閉じ終えるのを待つ処理は、その場で進める
vi.mock("@app/utils/modalHistory", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/modalHistory")>()),
  navigateAfterModalClose: (navigate: () => void) => navigate(),
}));

// 一覧そのものは取りに行かせず、受け取った値だけを出す。記録の有無は、テストから知らせる
const mounts: string[] = [];
let reportHasRecords: ((has: boolean) => void) | undefined;
vi.mock("@app/components/organisms/Record/Records", async () => {
  const { useEffect } = await import("react");
  return {
    default: function RecordsStub(props: {
      event_type: string;
      deck_id?: string;
      filter?: { q: string; deck: string; decks: string; type: string };
      onClearFilter?: () => void;
      onHasRecordsChange?: (has: boolean) => void;
      onShowAllTab?: () => void;
    }) {
      useEffect(() => {
        mounts.push(`${props.event_type}:${props.filter?.q ?? ""}`);
      }, [props.event_type, props.filter?.q]);
      reportHasRecords = props.onHasRecordsChange;
      return (
        <div data-testid="records">
          <span>{`tab=${props.event_type}`}</span>
          <span>{`deck_id=${props.deck_id}`}</span>
          <span>{`q=${props.filter?.q ?? ""}`}</span>
          <span>{`type=${props.filter?.type ?? ""}`}</span>
          <span>{`deck=${props.filter?.deck ?? ""}${props.filter?.decks ?? ""}`}</span>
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

const optionsCalls = vi.hoisted(() => [] as Array<{ deckId?: string }>);
vi.mock("@app/components/organisms/Record/Filter/useRecordListFilterOptions", () => ({
  useRecordListFilterOptions: (params: { deckId?: string }) => (optionsCalls.push(params), {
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

const renderSection = (hasMatches = true) =>
  render(<DeckRecordsSection deckId="deck-1" userId="user-1" hasMatches={hasMatches} />);

beforeEach(() => {
  mounts.length = 0;
  optionsCalls.length = 0;
  reportHasRecords = undefined;
  window.history.replaceState(null, "", "/decks/deck-1");
  window.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
});

// 絞り込んで0件の種別のタブに出す案内(「すべて」のタブには◯件あります)からの切り替え
describe("DeckRecordsSection の「すべて」のタブへの切り替え", () => {
  it("種別のタブの一覧から呼ぶと「すべて」に切り替わり、条件はそのまま。「すべて」の一覧には渡さない", () => {
    window.history.replaceState(null, "", "/decks/deck-1?q=%E3%82%B7%E3%83%86%E3%82%A3");
    renderSection();
    // 「すべて」のタブには切り替えを渡さない(案内を出さない)
    expect(screen.queryByRole("button", { name: "一覧のすべてを見る" })).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "公式イベント" }));
    expect(screen.getByTestId("records").textContent).toContain("tab=official");

    fireEvent.click(screen.getByRole("button", { name: "一覧のすべてを見る" }));

    expect(screen.getByTestId("records").textContent).toContain("tab=all");
    expect(screen.getByTestId("records").textContent).toContain("q=シティ");
    expect(document.querySelector("[role=tab][aria-selected=true]")?.textContent).toBe("すべて");
  });
});

describe("DeckRecordsSection の絞り込み", () => {
  it("シートで入れた条件を URL に書き、このデッキの一覧をその条件で作り直す。履歴は積まず、スクロールも動かさない", () => {
    window.history.replaceState(null, "", "/decks/deck-1?utm_source=x");
    const historyLength = window.history.length;
    renderSection();
    expect(screen.getByTestId("records").textContent).toContain("deck_id=deck-1");
    expect(screen.getByTestId("records").textContent).toContain("q=");

    fireEvent.click(screen.getByRole("button", { name: "絞り込み" }));
    // 使用デッキの項目は出さない(このデッキに決まっている)
    expect(optionsCalls.every((call) => call.deckId === "deck-1")).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "キーワード" }), { target: { value: "シティ" } });
    fireEvent.click(screen.getByRole("button", { name: "この条件で表示" }));

    const params = new URLSearchParams(window.location.search);
    expect(params.get("q")).toBe("シティ");
    // 条件以外のクエリは残す
    expect(params.get("utm_source")).toBe("x");
    expect(window.location.pathname).toBe("/decks/deck-1");
    expect(window.history.length).toBe(historyLength);
    expect(screen.getByTestId("records").textContent).toContain("q=シティ");
    expect(mounts).toEqual(["all:", "all:シティ"]);
    // この節はページの下のほうにある。先頭へ戻すと節が画面から外れる
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("URL の条件から始める(条件を入れて記録の詳細へ進み、戻ったとき)。チップの × で外せる", () => {
    window.history.replaceState(null, "", "/decks/deck-1?type=4");
    renderSection();

    expect(screen.getByTestId("records").textContent).toContain("type=4");
    fireEvent.click(screen.getByRole("button", { name: "ジムイベントの条件を外す" }));

    expect(window.location.search).toBe("");
    expect(screen.getByTestId("records").textContent).toContain("type=");
    expect(screen.getByTestId("records").textContent).not.toContain("type=4");
  });

  it("絞り込み中の空状態の「条件をクリア」でも条件を外す", () => {
    window.history.replaceState(null, "", "/decks/deck-1?q=%E5%B9%95%E5%BC%B5");
    renderSection();

    fireEvent.click(screen.getByRole("button", { name: "一覧の条件をクリア" }));

    expect(window.location.search).toBe("");
    expect(screen.queryByRole("button", { name: /の条件を外す$/ })).toBeNull();
  });

  it("タブを切り替えても条件は保つ(全タブに共通)", () => {
    window.history.replaceState(null, "", "/decks/deck-1?q=%E5%B9%95%E5%BC%B5");
    renderSection();

    fireEvent.click(screen.getByRole("tab", { name: "公式イベント" }));

    const list = screen.getByTestId("records").textContent;
    expect(list).toContain("tab=official");
    expect(list).toContain("q=幕張");
    expect(mounts).toEqual(["all:幕張", "official:幕張"]);
    expect(new URLSearchParams(window.location.search).get("q")).toBe("幕張");
  });

  it("URL に使用デッキの条件があっても使わない(このデッキの一覧のまま)。条件を変えたら URL からも消す", () => {
    window.history.replaceState(null, "", "/decks/deck-1?deck=01KDECK0000000000000000009&decks=archived&q=%E5%B9%95%E5%BC%B5");
    renderSection();

    const list = screen.getByTestId("records").textContent;
    expect(list).toContain("deck_id=deck-1");
    expect(list).toContain("deck=");
    expect(list).not.toContain("01KDECK0000000000000000009");
    expect(list).not.toContain("archived");
    // 効いている条件はキーワードだけ
    expect(screen.getByRole("button", { name: "絞り込み(1件の条件)" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "「幕張」の条件を外す" }));
    expect(window.location.search).toBe("");
  });

  it("この画面のまま URL の条件だけが変わったら、一覧の条件を URL に合わせ直す", () => {
    window.history.replaceState(null, "", "/decks/deck-1?q=%E5%B9%95%E5%BC%B5");
    const view = renderSection();
    expect(screen.getByTestId("records").textContent).toContain("q=幕張");

    window.history.pushState(null, "", "/decks/deck-1");
    view.rerender(<DeckRecordsSection deckId="deck-1" userId="user-1" hasMatches />);

    expect(screen.queryByRole("button", { name: /の条件を外す$/ })).toBeNull();
    expect(screen.getByTestId("records").textContent).not.toContain("幕張");
  });
});

describe("DeckRecordsSection の絞り込みのバーの出し分け", () => {
  it("対戦があるデッキは、最初の描画からバーを出す", () => {
    renderSection(true);
    expect(screen.getByRole("button", { name: "絞り込み" })).toBeTruthy();
  });

  it("対戦の無いデッキは、一覧に記録があると分かってからバーを出す。分かるまで場所は空けておく", () => {
    const { container } = renderSection(false);
    expect(screen.queryByRole("button", { name: "絞り込み" })).toBeNull();
    // バーの場所(あとから作ると一覧が下へ動く)
    expect(container.querySelector("div.h-8.w-full.min-w-0")).toBeTruthy();

    act(() => reportHasRecords?.(true));
    expect(screen.getByRole("button", { name: "絞り込み" })).toBeTruthy();
  });

  it("記録が無いと分かったデッキには、バーも場所も出さない", () => {
    const { container } = renderSection(false);

    act(() => reportHasRecords?.(false));

    expect(screen.queryByRole("button", { name: "絞り込み" })).toBeNull();
    expect(container.querySelector("div.h-8.w-full.min-w-0")).toBeNull();
  });

  it("ほかのタブに記録が無いだけでは「無い」と決めない", () => {
    renderSection(false);
    act(() => reportHasRecords?.(true));

    fireEvent.click(screen.getByRole("tab", { name: "Tonamel" }));
    act(() => reportHasRecords?.(false));

    expect(screen.getByRole("button", { name: "絞り込み" })).toBeTruthy();
  });

  it("対戦の無いデッキを条件付きの URL で開き、条件をすべて外しても、バーは出したままにする", () => {
    // 絞り込み中は一覧が記録の有無を知らせてこない。条件を外した瞬間に出す理由が無くなって消えていた
    window.history.replaceState(null, "", "/decks/deck-1?q=%E5%B9%95%E5%BC%B5");
    renderSection(false);

    fireEvent.click(screen.getByRole("tab", { name: "Tonamel" }));
    fireEvent.click(screen.getByRole("button", { name: "「幕張」の条件を外す" }));
    expect(screen.getByRole("button", { name: "絞り込み" })).toBeTruthy();

    // 記録の無い種別のタブで「無い」と知らされても、消さない(「すべて」に無いと分かるまで)
    act(() => reportHasRecords?.(false));
    expect(screen.getByRole("button", { name: "絞り込み" })).toBeTruthy();

    // 「すべて」タブで本当に無いと分かったら消す
    fireEvent.click(screen.getByRole("tab", { name: "すべて" }));
    act(() => reportHasRecords?.(false));
    expect(screen.queryByRole("button", { name: "絞り込み" })).toBeNull();
  });

  it("条件付きの URL で開いたときは、記録の有無が分かる前でもバーを出す(条件を外せるように)", () => {
    window.history.replaceState(null, "", "/decks/deck-1?q=%E5%B9%95%E5%BC%B5");
    renderSection(false);

    expect(screen.getByRole("button", { name: "絞り込み(1件の条件)" })).toBeTruthy();
  });
});
