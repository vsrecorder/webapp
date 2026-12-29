// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LIST_FILTER_COUNT_STALE } from "@app/components/molecules/ListFilter/listFilterChipLayout";
import TemplateDecks from "@app/components/templates/Decks";

import { DecksInitialDataType } from "@app/types/deck";
import { EMPTY_DECK_LIST_FILTER, parseDeckListFilter } from "@app/utils/deckListFilter";

/*
 * デッキ一覧の絞り込みの状態の持ち方。
 *
 * - 条件を変えると URL のクエリを書き換え、一覧を作り直す(読み込んだページを持ち越さない)
 * - サーバで取った1ページ目は、サーバが取ったときと同じタブ・同じ条件の一覧にだけ渡す
 * - 絞り込みで0件でも「デッキが1つも無い人」の表示にしない(切替とバーを残す)
 */

// jsdom は ResizeObserver を持たない(バーを貼り付ける useFixedBarAlignment などが使う)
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
 * モーダルを閉じ終えるのを待つ処理(navigateAfterModalClose)。ふだんはその場で進める。
 * holdNavigate を立てたテストだけ、渡された処理を溜めて、あとから自分で呼ぶ。
 */
const pendingNavigates: Array<() => void> = [];
let holdNavigate = false;
vi.mock("@app/utils/modalHistory", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/modalHistory")>()),
  navigateAfterModalClose: (navigate: () => void) => {
    if (holdNavigate) pendingNavigates.push(navigate);
    else navigate();
  },
}));

type LoadState = { isInitialLoaded: boolean; isEmpty: boolean; hasItems: boolean; totalCount?: number | null };

// 一覧そのものは取りに行かせず、受け取った値を出す。読み込み状態はテストから通知する
const mounts: string[] = [];
let reportLoadState: (state: LoadState) => void = () => {};
vi.mock("@app/components/organisms/Deck/Decks", async () => {
  const { useEffect } = await import("react");
  return {
    default: function DecksStub(props: {
      isArchived: boolean;
      filterQuery?: string;
      initialDecks?: unknown;
      header?: React.ReactNode;
      onClearFilter?: () => void;
      onCreated?: () => void;
      onLoadStateChange?: (state: LoadState) => void;
      sort?: string;
      onSwitchStatus?: () => void;
    }) {
      useEffect(() => {
        mounts.push(`${props.isArchived ? "archived" : "inuse"}:${props.filterQuery ?? ""}`);
      }, [props.isArchived, props.filterQuery]);
      useEffect(() => {
        reportLoadState = (state) => props.onLoadStateChange?.(state);
      });
      return (
        <div data-testid="decks">
          <div data-testid="header">{props.header}</div>
          <span>{`filter=${props.filterQuery ?? ""}`}</span>
          <span>{props.initialDecks ? "initial" : "no-initial"}</span>
          <span>{`sort=${props.sort ?? ""};`}</span>
          {props.onSwitchStatus && (
            <button type="button" onClick={props.onSwitchStatus}>
              もう片方を見る
            </button>
          )}
          <button type="button" onClick={props.onClearFilter}>
            一覧の条件をクリア
          </button>
          <button type="button" onClick={props.onCreated}>
            登録した
          </button>
        </div>
      );
    },
  };
});

vi.mock("@app/components/atoms/Floating/ScrollUpFloating", () => ({ default: () => null }));
vi.mock("@app/components/atoms/Floating/FloatingButtonClearance", () => ({ default: () => null }));
vi.mock("@app/components/molecules/Floating/CreateDeckFloating", () => ({ default: () => null }));
vi.mock("@app/components/molecules/DeckSegmentedControl", () => ({ default: () => null }));
vi.mock("@app/components/molecules/DeckViewToggle", () => ({
  default: () => <div data-testid="view-toggle" />,
}));
vi.mock("@app/hooks/useDeckListView", () => ({ useDeckListView: () => "gallery" }));
vi.mock("@app/components/organisms/Deck/Filter/useDeckListFilterOptions", () => ({
  useDeckListFilterOptions: () => ({
    monthOptions: [],
    yearOptions: [],
    environmentOptions: [],
    seasonOptions: [],
    currentSeason: "",
    markOptions: [],
    currentMark: "",
    tagOptions: [],
  }),
}));

const LOADED = { isInitialLoaded: true, isEmpty: false, hasItems: true };
const EMPTY = { isInitialLoaded: true, isEmpty: true, hasItems: false };

const deckPage = (n: number) =>
  ({ decks: Array.from({ length: n }, (_, i) => ({ cursor: `c${i}`, data: { id: `d${i}` } })), has_next: false });
const initialOf = (n: number, patch: Partial<DecksInitialDataType> = {}) =>
  ({
    renderId: "r1",
    decks: deckPage(n),
    kizuna: { decks: [] },
    usage: { decks: [] },
    hasArchived: null,
    ...patch,
  }) as unknown as DecksInitialDataType;

// URL の条件でサーバが描いた、という形で描く
function show(
  initial: DecksInitialDataType = initialOf(2),
  initialFilterQuery = window.location.search,
  initialSort: "" | "recent" | "matches" = "",
) {
  const params = new URLSearchParams(initialFilterQuery);
  return render(
    <TemplateDecks
      userId="u1"
      initial={initial}
      initialTab="inuse"
      initialFilter={parseDeckListFilter((key) => params.get(key))}
      initialSort={initialSort}
    />,
  );
}

const decksText = () => screen.getByTestId("decks").textContent ?? "";
const header = () => within(screen.getByTestId("header"));

beforeEach(() => {
  mounts.length = 0;
  pendingNavigates.length = 0;
  holdNavigate = false;
  reportLoadState = () => {};
  window.history.replaceState(null, "", "/decks");
  window.scrollTo = vi.fn();
  // アーカイブ済みの有無の確認(利用中が0件のとき)
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ decks: [] })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.cookie = "decksSelectedTab=; path=/; max-age=0";
  document.cookie = "deckListSort=; path=/; max-age=0";
  sessionStorage.clear();
});

describe("TemplateDecks の絞り込み", () => {
  it("ヘッダーの2段目に絞り込みのバーを出す", () => {
    show();

    expect(header().getByRole("radiogroup", { name: "デッキの状態" })).toBeTruthy();
    expect(header().getByRole("button", { name: "絞り込み" })).toBeTruthy();
    expect(decksText()).toContain("filter=");
    expect(decksText()).toContain("initial");
  });

  it("URL の条件で一覧を出し、サーバの1ページ目をそのまま使う", () => {
    window.history.replaceState(null, "", "/decks?usage=used&utm_source=x");
    show();

    expect(decksText()).toContain("filter=usage=used");
    expect(decksText()).not.toContain("no-initial");
    expect(header().getByRole("button", { name: "記録で使ったの条件を外す" })).toBeTruthy();
  });

  it("使い回された古い描画(条件が URL と違う)なら、サーバの1ページ目は渡さない", () => {
    window.history.replaceState(null, "", "/decks?usage=used");
    show(initialOf(2), "");

    expect(decksText()).toContain("filter=usage=used");
    expect(decksText()).toContain("no-initial");
  });

  it("チップの × で条件を外すと、URL を書き換えて一覧を作り直し、先頭へ戻す", () => {
    window.history.replaceState(null, "", "/decks?usage=used&q=%E3%83%9C%E3%83%A0&utm_source=x");
    show();
    expect(mounts).toEqual([`inuse:usage=used&q=${encodeURIComponent("ボム")}`]);

    fireEvent.click(header().getByRole("button", { name: "記録で使ったの条件を外す" }));

    expect(window.location.search).toBe(`?utm_source=x&q=${encodeURIComponent("ボム")}`);
    expect(mounts).toHaveLength(2);
    expect(mounts[1]).toBe(`inuse:q=${encodeURIComponent("ボム")}`);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
    // サーバの1ページ目は前の条件のもの
    expect(decksText()).toContain("no-initial");
  });

  it("条件を元に戻しても、サーバの1ページ目は出し直さない(その間に一覧が変わっているかもしれない)", () => {
    window.history.replaceState(null, "", "/decks?usage=used");
    show();
    expect(decksText()).not.toContain("no-initial");

    fireEvent.click(screen.getByRole("button", { name: "一覧の条件をクリア" }));
    expect(window.location.search).toBe("");
    expect(decksText()).toContain("no-initial");
  });

  it("シートで選んで「この条件で表示」を押すと、その条件の一覧になる", async () => {
    show();

    fireEvent.click(header().getByRole("button", { name: "絞り込み" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "使っていないデッキ" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));

    expect(window.location.search).toBe("?usage=unused");
    expect(decksText()).toContain("filter=usage=unused");
  });

  it("タブを切り替えても条件は保つ", () => {
    window.history.replaceState(null, "", "/decks?usage=used");
    show();
    act(() => reportLoadState(LOADED));

    fireEvent.click(header().getByRole("radio", { name: "アーカイブ済み" }));

    expect(mounts.at(-1)).toBe("archived:usage=used");
    expect(window.location.search).toBe("?usage=used");
  });

  it("絞り込んで0件でも、切替とバーを残す(デッキが1つも無い人の表示にしない)", async () => {
    window.history.replaceState(null, "", "/decks?usage=unused");
    show(initialOf(0));

    act(() => reportLoadState(EMPTY));

    expect(header().getByRole("radiogroup", { name: "デッキの状態" })).toBeTruthy();
    expect(header().getByRole("button", { name: "絞り込み(1件の条件)" })).toBeTruthy();
    expect(header().getByTestId("view-toggle")).toBeTruthy();
    // アーカイブ済みの有無も確かめに行かない
    expect(fetch).not.toHaveBeenCalled();
  });

  it("条件なしで0件なら、これまでどおりヘッダーごと出さない", async () => {
    show(initialOf(0, { hasArchived: false }));

    expect(screen.getByTestId("header").textContent).toBe("");
    expect(screen.queryByRole("button", { name: /^絞り込み/ })).toBeNull();
  });

  it("条件を変えたあとは、読み込みを待つ間も切替を骨格に戻さない", () => {
    window.history.replaceState(null, "", "/decks?usage=used");
    show();

    fireEvent.click(screen.getByRole("button", { name: "一覧の条件をクリア" }));
    // 作り直した一覧が、読み込み前を通知する
    act(() => reportLoadState({ isInitialLoaded: false, isEmpty: false, hasItems: false }));

    expect(header().getByRole("radiogroup", { name: "デッキの状態" })).toBeTruthy();
    expect(header().getByRole("button", { name: "絞り込み" })).toBeTruthy();
  });

  it("デッキを登録したら条件を外す。URL は登録のモーダルを閉じ終えてから書く", async () => {
    window.history.replaceState(null, "", "/decks?usage=unused");
    holdNavigate = true;
    show();

    fireEvent.click(screen.getByRole("button", { name: "登録した" }));
    // まだモーダルが開いている間は、URL を書き換えない
    expect(window.location.search).toBe("?usage=unused");
    expect(pendingNavigates).toHaveLength(1);

    act(() => pendingNavigates[0]());
    expect(window.location.search).toBe("");
    await waitFor(() => expect(decksText()).toContain("filter="));
    expect(mounts.at(-1)).toBe("inuse:");
  });

  it("条件が無いときの登録では、URL に触れない", () => {
    holdNavigate = true;
    show();

    fireEvent.click(screen.getByRole("button", { name: "登録した" }));
    expect(pendingNavigates).toHaveLength(0);
  });

  it("条件なしの既定値で描ける(initialFilter を渡さない呼び出し)", () => {
    render(<TemplateDecks userId="u1" initial={initialOf(1)} initialTab="inuse" />);

    expect(decksText()).toContain("initial");
    expect(EMPTY_DECK_LIST_FILTER.usage).toBe("");
  });
});

/*
 * 並び順。cookie に覚え、変えたら一覧を作り直す(カーソルの形が並びごとに違う)。
 */
describe("TemplateDecks の並び順", () => {
  const sortCookie = () => /deckListSort=([^;]*)/.exec(document.cookie)?.[1];
  const chooseSort = async (current: string, next: RegExp) => {
    fireEvent.click(header().getByRole("button", { name: `並び順(${current})` }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("radio", { name: next }));
  };

  it("バーの右端に並び順のボタンを出し、既定は登録順", () => {
    show();

    expect(header().getByRole("button", { name: "並び順(登録順)" })).toBeTruthy();
    expect(decksText()).toContain("sort=;");
    expect(decksText()).not.toContain("no-initial");
  });

  it("サーバが cookie の並びで描いたら、その並びで一覧を出し、1ページ目をそのまま使う", () => {
    document.cookie = "deckListSort=recent; path=/";
    show(initialOf(2), "", "recent");

    expect(header().getByRole("button", { name: "並び順(最近使った順)" })).toBeTruthy();
    expect(decksText()).toContain("sort=recent;");
    expect(decksText()).not.toContain("no-initial");
  });

  it("使い回された古い描画(並びが cookie と違う)なら、cookie の並びで出し、1ページ目は渡さない", () => {
    document.cookie = "deckListSort=matches; path=/";
    show(initialOf(2), "", "");

    expect(decksText()).toContain("sort=matches;");
    expect(decksText()).toContain("no-initial");
  });

  it("シートで選ぶと、cookie に覚えて一覧を作り直し、先頭へ戻す", async () => {
    show();
    expect(mounts).toHaveLength(1);

    await chooseSort("登録順", /最近使った順/);

    expect(sortCookie()).toBe("recent");
    expect(decksText()).toContain("sort=recent;");
    expect(mounts).toHaveLength(2);
    // サーバの1ページ目は前の並びのもの
    expect(decksText()).toContain("no-initial");
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
    expect(header().getByRole("button", { name: "並び順(最近使った順)" })).toBeTruthy();
  });

  it("既定へ戻すと cookie を消す。サーバの1ページ目は出し直さない", async () => {
    show();
    await chooseSort("登録順", /対戦数が多い順/);
    await chooseSort("対戦数順", /登録が新しい順/);

    expect(sortCookie()).toBeUndefined();
    expect(decksText()).toContain("sort=;");
    expect(decksText()).toContain("no-initial");
  });

  it("並びを変えても、絞り込みの条件と URL はそのまま", async () => {
    window.history.replaceState(null, "", "/decks?usage=used");
    show();

    await chooseSort("登録順", /最近使った順/);

    expect(window.location.search).toBe("?usage=used");
    expect(decksText()).toContain("filter=usage=used");
    expect(mounts.at(-1)).toBe("inuse:usage=used");
  });

  it("並びを変えたあとは、読み込みを待つ間も切替を骨格に戻さない", async () => {
    show();
    await chooseSort("登録順", /最近使った順/);
    act(() => reportLoadState({ isInitialLoaded: false, isEmpty: false, hasItems: false }));

    expect(header().getByRole("radiogroup", { name: "デッキの状態" })).toBeTruthy();
    expect(header().getByRole("button", { name: "並び順(最近使った順)" })).toBeTruthy();
  });
});

/*
 * 件数。一覧が通知した件数を「絞り込み」の右に出す。読み込み直している間は前の件数を薄く出す。
 */
describe("TemplateDecks の件数", () => {
  it("サーバの1ページ目に件数があれば、最初から出す", () => {
    show(initialOf(2, { decks: { ...deckPage(2), total_count: 2 } as never }));

    const status = header().getByRole("status");
    expect(status.textContent).toBe("2件");
    expect(status.className).not.toContain(LIST_FILTER_COUNT_STALE);
  });

  it("件数を返さない上流では出さない", () => {
    show();
    act(() => reportLoadState(LOADED));

    expect(header().queryByRole("status")).toBeNull();
  });

  it("一覧が通知した件数を出し、条件を変えて読み込み直す間は前の件数を残す", () => {
    window.history.replaceState(null, "", "/decks?usage=used");
    show();
    act(() => reportLoadState({ ...LOADED, totalCount: 12 }));
    expect(header().getByRole("status").textContent).toBe("12件");
    expect(header().getByRole("status").className).not.toContain(LIST_FILTER_COUNT_STALE);

    fireEvent.click(screen.getByRole("button", { name: "一覧の条件をクリア" }));
    // 作り直した一覧が読み込み中を通知する
    act(() => reportLoadState({ isInitialLoaded: false, isEmpty: false, hasItems: false, totalCount: null }));
    expect(header().getByRole("status").textContent).toBe("12件");
    expect(header().getByRole("status").className).toContain(LIST_FILTER_COUNT_STALE);

    act(() => reportLoadState({ ...LOADED, totalCount: 30 }));
    expect(header().getByRole("status").textContent).toBe("30件");
    expect(header().getByRole("status").className).not.toContain(LIST_FILTER_COUNT_STALE);
  });

  it("絞り込んで0件なら「0件」を出す", () => {
    window.history.replaceState(null, "", "/decks?usage=unused");
    show(initialOf(0, { decks: { ...deckPage(0), total_count: 0 } as never }));
    act(() => reportLoadState({ ...EMPTY, totalCount: 0 }));

    expect(header().getByRole("status").textContent).toBe("0件");
  });
});

/*
 * 絞り込んで0件のときの、もう片方(利用中 ⇔ アーカイブ済み)への切り替え。案内は一覧(Decks)が出す。
 */
describe("TemplateDecks のもう片方への切り替え", () => {
  it("一覧から呼ばれたら、条件を保ったままタブを切り替える", () => {
    window.history.replaceState(null, "", "/decks?usage=used");
    show(initialOf(0));
    act(() => reportLoadState(EMPTY));

    fireEvent.click(screen.getByRole("button", { name: "もう片方を見る" }));
    expect(mounts.at(-1)).toBe("archived:usage=used");
    expect(window.location.search).toBe("?usage=used");

    fireEvent.click(screen.getByRole("button", { name: "もう片方を見る" }));
    expect(mounts.at(-1)).toBe("inuse:usage=used");
  });

  it("デッキが1つも無い人(状態切替を出さない)には、切り替えの道を渡さない", () => {
    show(initialOf(0, { hasArchived: false }));

    expect(screen.queryByRole("button", { name: "もう片方を見る" })).toBeNull();
  });
});
