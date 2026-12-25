// @vitest-environment jsdom
import { useEffect } from "react";

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DisplayRecordsModal from "@app/components/organisms/Deck/Modal/DisplayRecordsModal";

import { DeckGetByIdResponseType } from "@app/types/deck";
import { RecordListFilter } from "@app/utils/recordListFilter";

/*
 * デッキの記録一覧モーダルの絞り込み。
 *
 * - 記録があればバーを出し、選んだ条件を一覧(Records)へ渡す。デッキはこのデッキに決まっている
 * - 記録の無いデッキではバーを出さない
 * - 条件はモーダルの中だけで持ち、閉じると外す。詳細から戻って開き直すときだけ復元する
 *
 * 一覧とバーの中身はそれぞれのテストで確かめるので、ここでは受け取ったものだけ見る。
 */

// jsdom は ResizeObserver と要素の scrollTo を持たない(タブ・モーダルの部品とスクロール位置の復元が使う)
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollTo = function scrollTo() {} as Element["scrollTo"];

// 一覧が読み込み終えて親へ知らせる「記録があるか」(タブごと。null は読み込み中で、何も知らせない)
const state = vi.hoisted(() => ({ has: {} as Record<string, boolean | null> }));

vi.mock("@app/components/organisms/Record/Records", () => ({
  default: function MockRecords(props: {
    event_type: string;
    deck_id: string;
    filter?: RecordListFilter;
    onHasRecordsChange?: (hasRecords: boolean) => void;
    onShowAllTab?: () => void;
  }) {
    const { onHasRecordsChange, event_type } = props;
    useEffect(() => {
      const has = state.has[event_type] ?? null;
      if (has !== null) onHasRecordsChange?.(has);
    }, [onHasRecordsChange, event_type]);
    return (
      <div
        data-testid={`records-${props.event_type}`}
        data-deck={props.deck_id}
        data-reg={props.filter?.reg ?? ""}
        data-type={props.filter?.type ?? ""}
      >
        {props.onShowAllTab && (
          <button type="button" onClick={props.onShowAllTab}>
            一覧のすべてを見る
          </button>
        )}
      </div>
    );
  },
}));

vi.mock("@app/components/organisms/Record/Filter/RecordListFilterBar", () => ({
  default: function MockBar(props: {
    filter: RecordListFilter;
    onChange: (filter: RecordListFilter) => void;
    placement?: string;
    deckId?: string;
  }) {
    return (
      <button
        type="button"
        data-placement={props.placement}
        data-deck={props.deckId}
        onClick={() => props.onChange({ ...props.filter, reg: "1" })}
      >
        バーで条件を選ぶ
      </button>
    );
  },
}));

const DECK = {
  id: "01KDECK0000000000000000002",
  user_id: "user-1",
  archived_at: "0001-01-01T00:00:00Z",
} as unknown as DeckGetByIdResponseType;

const OTHER_DECK = {
  ...DECK,
  id: "01KDECK0000000000000000003",
} as unknown as DeckGetByIdResponseType;

const renderModal = (isOpen = true) =>
  render(<DisplayRecordsModal deck={DECK} isOpen={isOpen} onOpenChange={() => {}} onClose={() => {}} />);

const records = (tab = "all") => screen.getByTestId(`records-${tab}`);

beforeEach(() => {
  state.has = { all: true, official: true, tonamel: false, unofficial: false };
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
});

// 絞り込んで0件の種別のタブに出す案内(「すべて」のタブには◯件あります)からの切り替え
describe("DisplayRecordsModal の「すべて」のタブへの切り替え", () => {
  it("種別のタブの一覧から呼ぶと「すべて」に切り替わり、条件はそのまま。「すべて」の一覧には渡さない", async () => {
    renderModal();
    fireEvent.click(await screen.findByRole("button", { name: "バーで条件を選ぶ" }));
    await waitFor(() => expect(records().getAttribute("data-reg")).toBe("1"));
    // 「すべて」のタブには切り替えを渡さない(案内を出さない)
    expect(screen.queryByRole("button", { name: "一覧のすべてを見る" })).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "公式イベント" }));
    await screen.findByTestId("records-official");

    fireEvent.click(screen.getByRole("button", { name: "一覧のすべてを見る" }));

    await waitFor(() =>
      expect(document.querySelector("[role=tab][aria-selected=true]")?.textContent).toBe("すべて"),
    );
    expect(records().getAttribute("data-reg")).toBe("1");
  });
});

describe("DisplayRecordsModal の絞り込み", () => {
  it("記録があればバーを出し、選んだ条件をこのデッキの一覧へ渡して保存する", async () => {
    renderModal();

    const bar = await screen.findByRole("button", { name: "バーで条件を選ぶ" });
    expect(bar.getAttribute("data-placement")).toBe("inline");
    expect(bar.getAttribute("data-deck")).toBe(DECK.id);
    expect(records().getAttribute("data-deck")).toBe(DECK.id);
    expect(records().getAttribute("data-reg")).toBe("");

    fireEvent.click(bar);
    await waitFor(() => expect(records().getAttribute("data-reg")).toBe("1"));
    expect(sessionStorage.getItem("deckRecordsModalFilter")).toBe("reg=1");
    // どのデッキの条件かも一緒に残す(ほかのデッキのモーダルに戻さないため)
    expect(sessionStorage.getItem("deckRecordsModalDeckId")).toBe(DECK.id);
  });

  it("記録の無いデッキではバーを出さない。ほかのタブへ切り替えても出さない", async () => {
    state.has = { all: false, official: false, tonamel: false, unofficial: false };
    renderModal();

    await screen.findByTestId("records-all");
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "バーで条件を選ぶ" })).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "公式イベント" }));
    await screen.findByTestId("records-official");
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "バーで条件を選ぶ" })).toBeNull();
  });

  it("本文は縦にだけ送る(iOS で一覧が左右に跳ねない)", async () => {
    // iOS では react-aria の overscroll-behavior: contain のせいで、横にも auto の本文が横の動きを受け取って
    // 跳ね返る。横の跳ね返りを切り(overscroll-x-none)、横の指の動きをスクロールに使わない(touch-pan-y)
    renderModal();

    const list = await screen.findByTestId("records-all");
    const body = list.closest<HTMLElement>("[class*='overflow-y-auto']");
    expect(body).toBeTruthy();
    expect(body!.className).toContain("overscroll-x-none");
    expect(body!.className).toContain("touch-pan-y");
  });

  it("読み込み終えるまではバーを出さない(記録の無いデッキで一瞬出て消えないように)。場所は空けておく", async () => {
    state.has = { all: null };
    renderModal();

    const list = await screen.findByTestId("records-all");
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "バーで条件を選ぶ" })).toBeNull();
    // バーの場所(h-9)は最初からある(出たときに一覧が動かない)
    const sticky = list.parentElement?.previousElementSibling as HTMLElement;
    expect(sticky.className).toContain("sticky");
    expect(sticky.firstElementChild?.className).toContain("h-9");
  });

  it("「すべて」が読み込み中でも、ほかのタブに記録があればバーを出す", async () => {
    state.has = { all: null, official: true };
    renderModal();

    await screen.findByTestId("records-all");
    fireEvent.click(screen.getByRole("tab", { name: "公式イベント" }));
    expect(await screen.findByRole("button", { name: "バーで条件を選ぶ" })).toBeTruthy();
  });

  it("閉じると条件を外す(次に開いたときは条件なし)", async () => {
    const { rerender } = renderModal();
    fireEvent.click(await screen.findByRole("button", { name: "バーで条件を選ぶ" }));
    await waitFor(() => expect(records().getAttribute("data-reg")).toBe("1"));

    rerender(<DisplayRecordsModal deck={DECK} isOpen={false} onOpenChange={() => {}} onClose={() => {}} />);
    rerender(<DisplayRecordsModal deck={DECK} isOpen onOpenChange={() => {}} onClose={() => {}} />);

    await waitFor(() => expect(records().getAttribute("data-reg")).toBe(""));
    expect(sessionStorage.getItem("deckRecordsModalFilter")).toBe("");
    expect(sessionStorage.getItem("deckRecordsModalDeckId")).toBe(DECK.id);
  });

  it("閉じると保存も消す", async () => {
    const { rerender } = renderModal();
    fireEvent.click(await screen.findByRole("button", { name: "バーで条件を選ぶ" }));
    await waitFor(() => expect(sessionStorage.getItem("deckRecordsModalFilter")).toBe("reg=1"));

    rerender(<DisplayRecordsModal deck={DECK} isOpen={false} onOpenChange={() => {}} onClose={() => {}} />);

    await waitFor(() => expect(sessionStorage.getItem("deckRecordsModalFilter")).toBeNull());
    expect(sessionStorage.getItem("deckRecordsModalSelectedTab")).toBeNull();
    expect(sessionStorage.getItem("deckRecordsModalDeckId")).toBeNull();
  });

  it("閉じているモーダルは保存しない(一度開いたデッキごとに残り、開いているモーダルの保存を上書きしてしまう)", async () => {
    renderModal();
    fireEvent.click(await screen.findByRole("button", { name: "バーで条件を選ぶ" }));
    await waitFor(() => expect(sessionStorage.getItem("deckRecordsModalFilter")).toBe("reg=1"));

    render(<DisplayRecordsModal deck={OTHER_DECK} isOpen={false} onOpenChange={() => {}} onClose={() => {}} />);
    await act(async () => {});

    expect(sessionStorage.getItem("deckRecordsModalFilter")).toBe("reg=1");
    expect(sessionStorage.getItem("deckRecordsModalSelectedTab")).toBe("all");
    expect(sessionStorage.getItem("deckRecordsModalDeckId")).toBe(DECK.id);
  });

  // 詳細から、このデッキ(DECK)の記録一覧モーダルへ戻ってきたときの sessionStorage
  const setReturnFromDetail = ({ savedDeckId = DECK.id } = {}) => {
    sessionStorage.setItem("reopenModalRecordId", "01KREC00000000000000000001");
    sessionStorage.setItem("deckRecordsModalSelectedTab", "official");
    sessionStorage.setItem("deckRecordsModalFilter", "reg=1&type=4");
    sessionStorage.setItem("deckRecordsModalDeckId", savedDeckId);
  };

  it("詳細から戻って開き直すときは、タブと条件を復元する", async () => {
    setReturnFromDetail();

    renderModal();

    const official = await screen.findByTestId("records-official");
    expect(official.getAttribute("data-reg")).toBe("1");
    expect(official.getAttribute("data-type")).toBe("4");
  });

  it("保存したのがほかのデッキなら、タブも条件も復元しない", async () => {
    // 戻った先で記録が見つからず再開の印が残ったまま、ほかのデッキの記録一覧を開いたとき(2026-12-13 に再現)
    setReturnFromDetail({ savedDeckId: OTHER_DECK.id });

    renderModal();

    const all = await screen.findByTestId("records-all");
    expect(all.getAttribute("data-reg")).toBe("");
    expect(screen.queryByTestId("records-official")).toBeNull();
  });
});
