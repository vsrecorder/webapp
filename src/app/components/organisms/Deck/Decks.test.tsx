// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import Decks from "@app/components/organisms/Deck/Decks";

import { DeckGetResponseType } from "@app/types/deck";

// 捨てる処理はサーバーアクションを呼ぶので、呼んだことだけを見る
const { refreshPrefetchedPages } = vi.hoisted(() => ({ refreshPrefetchedPages: vi.fn() }));
vi.mock("@app/utils/routerCacheClient", () => ({ refreshPrefetchedPages }));

// 一覧の形を覚える処理(次に開くときの骨格のため)。呼んだことだけを見る
const { rememberDeckList } = vi.hoisted(() => ({ rememberDeckList: vi.fn() }));
vi.mock("@app/utils/deckListShape", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/deckListShape")>()),
  rememberDeckList,
}));

vi.mock("@heroui/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@heroui/react")>()),
  addToast: vi.fn(() => "toast-1"),
}));

// カードの中身は重いので、一覧とやり取りする部分だけにする
vi.mock("@app/components/organisms/Deck/DeckCard", () => ({
  default: ({
    deckData,
    isFavorited,
    onToggleFavorite,
    onRemove,
  }: {
    deckData: { id: string; name: string };
    isFavorited: boolean;
    onToggleFavorite: (id: string, next: boolean) => void;
    onRemove: (id: string) => void;
  }) => (
    <div>
      <button
        aria-pressed={isFavorited}
        onClick={() => onToggleFavorite(deckData.id, !isFavorited)}
      >
        {deckData.name}の★
      </button>
      <button onClick={() => onRemove(deckData.id)}>{deckData.name}を外す</button>
    </div>
  ),
}));

const ZERO = "0001-01-01T00:00:00Z";
const deck = (id: string, name: string, favorited_at = ZERO) => ({
  cursor: id,
  data: { id, name, favorited_at, archived_at: ZERO, pokemon_sprites: [] },
});
const initialDecks = {
  decks: [deck("d1", "A", "2026-12-01T10:00:00+09:00"), deck("d2", "B")],
} as unknown as DeckGetResponseType;

function renderDecks(status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === "PATCH"
        ? Response.json({ id: "d2", favorited_at: "2026-12-24T17:00:00+09:00" }, { status })
        : Response.json({ decks: [] }),
    ),
  );
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <Decks
        userId="u1"
        isArchived={false}
        initialDecks={initialDecks}
        initialKizuna={{ decks: [] } as never}
        initialUsage={{ decks: [] } as never}
        isInitialFresh
      />
    </SWRConfig>,
  );
}

const star = (name: string) => screen.findByRole("button", { name: `${name}の★` });

afterEach(() => {
  cleanup();
  refreshPrefetchedPages.mockClear();
  rememberDeckList.mockClear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Decks", () => {
  // 捨てないと、ホームに戻ったときに変える前の相棒デッキが出る
  it("お気に入りを変えたら、先読みしたホームを捨てる", async () => {
    renderDecks();
    fireEvent.click(await star("B"));

    await waitFor(() => expect(refreshPrefetchedPages).toHaveBeenCalledTimes(1));
    expect((await star("A")).getAttribute("aria-pressed")).toBe("false");
    expect((await star("B")).getAttribute("aria-pressed")).toBe("true");
  });

  it("お気に入りの変更に失敗したら、捨てない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderDecks(500);
    fireEvent.click(await star("B"));

    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(refreshPrefetchedPages).not.toHaveBeenCalled();
    expect((await star("A")).getAttribute("aria-pressed")).toBe("true");
  });

  it("削除・アーカイブでデッキが外れたときも、先読みしたホームを捨てる", async () => {
    renderDecks();
    fireEvent.click(await screen.findByRole("button", { name: "Aを外す" }));

    expect(refreshPrefetchedPages).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Aの★" })).toBeNull();
  });
});

/*
 * 絞り込み(条件は親が URL に持ち、ここへは URL のクエリの形で渡す)。
 */
describe("Decks の絞り込み", () => {
  const FILTER = `usage=used&q=${encodeURIComponent("ボム")}`;

  // 一覧を BFF から取らせる(サーバの1ページ目を渡さない)
  function renderFiltered(
    pages: Record<string, unknown>,
    props: Partial<React.ComponentProps<typeof Decks>> = {},
  ) {
    const fetchMock = vi.fn(async (url: string) => {
      const cursor = new URL(url, "http://localhost").searchParams.get("cursor") ?? "";
      return Response.json(pages[cursor] ?? { decks: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <Decks
          userId="u1"
          isArchived={false}
          initialKizuna={{ decks: [] } as never}
          initialUsage={{ decks: [] } as never}
          isInitialFresh
          filterQuery={FILTER}
          {...props}
        />
      </SWRConfig>,
    );
    return () => fetchMock.mock.calls.map(([url]) => url);
  }

  it("1ページ目にも続きにも、条件を付けて取る", async () => {
    const urls = renderFiltered({
      "": { decks: [deck("d1", "A")], has_next: true },
      d1: { decks: [deck("d2", "B")] },
    });

    await star("A");
    expect(urls()).toEqual([`/api/decks?archived=false&cursor=&${FILTER}`]);

    fireEvent.click(screen.getByRole("button", { name: "更に読み込む" }));
    await star("B");
    expect(urls()[1]).toBe(`/api/decks?archived=false&cursor=d1&${FILTER}`);
  });

  it("条件が無ければ、何も付けずに取る", async () => {
    const urls = renderFiltered({ "": { decks: [deck("d1", "A")] } }, { filterQuery: "" });

    await star("A");
    expect(urls()).toEqual(["/api/decks?archived=false&cursor="]);
  });

  it("使い回しの1ページ目を取り直すときも、条件を付ける", async () => {
    const urls = renderFiltered({}, { initialDecks, isInitialFresh: false });

    await waitFor(() => expect(urls()).toContain(`/api/decks?archived=false&cursor=&${FILTER}`));
  });

  it("絞り込んで0件なら、登録の案内ではなく条件を見直す道を出す", async () => {
    const onClearFilter = vi.fn();
    renderFiltered({ "": { decks: [] } }, { onClearFilter });

    expect(await screen.findByText("条件に合うデッキはありません")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "デッキを登録する" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "条件をクリア" }));
    expect(onClearFilter).toHaveBeenCalledTimes(1);
  });

  it("アーカイブ済みでも、絞り込んで0件なら同じ案内を出す", async () => {
    renderFiltered({ "": { decks: [] } }, { isArchived: true });

    expect(await screen.findByText("条件に合うデッキはありません")).toBeTruthy();
    expect(screen.getByText(/アーカイブ済みのデッキの中から探しています/)).toBeTruthy();
  });

  it("絞り込み中の一覧の形は覚えない(次に条件なしで開いたときの骨格が、絞り込んだ件数になる)", async () => {
    renderFiltered({ "": { decks: [deck("d1", "A")] } });
    await star("A");
    expect(rememberDeckList).not.toHaveBeenCalled();

    cleanup();
    renderFiltered({ "": { decks: [deck("d1", "A")] } }, { filterQuery: "" });
    await star("A");
    await waitFor(() => expect(rememberDeckList).toHaveBeenCalledWith("inuse", [false]));
  });
});

/*
 * 並び順(親が cookie に持ち、ここへは値で渡す)。続きを取るカーソルは上流が並びごとに作る。
 */
describe("Decks の並び順", () => {
  function renderSorted(pages: Record<string, unknown>, props: Partial<React.ComponentProps<typeof Decks>> = {}) {
    const fetchMock = vi.fn(async (url: string) => {
      const cursor = new URL(url, "http://localhost").searchParams.get("cursor") ?? "";
      return Response.json(pages[cursor] ?? { decks: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <Decks
          userId="u1"
          isArchived={false}
          initialKizuna={{ decks: [] } as never}
          initialUsage={{ decks: [] } as never}
          isInitialFresh
          {...props}
        />
      </SWRConfig>,
    );
    return () => fetchMock.mock.calls.map(([url]) => url as string);
  }

  it("並びを付けて取り、続きにも同じ並びを付ける", async () => {
    // 並びを指定したときのカーソルは base64 で、+ や / や = を含むことがある
    const cursor = "eyJz+3J0/A==";
    const urls = renderSorted(
      {
        "": { decks: [{ ...deck("d1", "A"), cursor }], has_next: true },
        [cursor]: { decks: [deck("d2", "B")] },
      },
      { sort: "recent" },
    );

    await star("A");
    expect(urls()).toEqual(["/api/decks?archived=false&cursor=&sort=recent"]);

    fireEvent.click(screen.getByRole("button", { name: "更に読み込む" }));
    await star("B");
    // + が空白に化けないよう、カーソルはエスケープして送る
    expect(urls()[1]).toBe(`/api/decks?archived=false&cursor=${encodeURIComponent(cursor)}&sort=recent`);
    expect(new URL(urls()[1], "http://localhost").searchParams.get("cursor")).toBe(cursor);
  });

  it("絞り込みと並びを両方付ける", async () => {
    const urls = renderSorted({ "": { decks: [deck("d1", "A")] } }, { sort: "matches", filterQuery: "usage=used" });

    await star("A");
    expect(urls()).toEqual(["/api/decks?archived=false&cursor=&usage=used&sort=matches"]);
  });

  it("使い回しの1ページ目を取り直すときも、並びを付ける", async () => {
    const urls = renderSorted({}, { initialDecks, isInitialFresh: false, sort: "recent" });

    await waitFor(() => expect(urls()).toContain("/api/decks?archived=false&cursor=&sort=recent"));
  });
});

/*
 * 件数(上流が先頭のページでだけ返す total_count)。一覧の上の件数表示のために、親へ通知する。
 */
describe("Decks の件数", () => {
  function renderCounted(pages: Record<string, unknown>, props: Partial<React.ComponentProps<typeof Decks>> = {}) {
    const onLoadStateChange = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const cursor = new URL(url, "http://localhost").searchParams.get("cursor") ?? "";
        return Response.json(pages[cursor] ?? { decks: [] });
      }),
    );
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <Decks
          userId="u1"
          isArchived={false}
          initialKizuna={{ decks: [] } as never}
          initialUsage={{ decks: [] } as never}
          isInitialFresh
          onLoadStateChange={onLoadStateChange}
          {...props}
        />
      </SWRConfig>,
    );
    return () => onLoadStateChange.mock.calls.at(-1)?.[0].totalCount;
  }

  it("サーバで取った1ページ目の件数を、最初から通知する", async () => {
    const total = renderCounted({}, { initialDecks: { ...initialDecks, total_count: 2 } });

    await star("A");
    expect(total()).toBe(2);
  });

  it("取り終えるまでは「まだ分からない」、取れたら件数を通知する", async () => {
    const total = renderCounted({ "": { decks: [deck("d1", "A")], has_next: true, total_count: 40 } });
    expect(total()).toBeNull();

    await star("A");
    await waitFor(() => expect(total()).toBe(40));
  });

  it("続きのページは件数を返さない。先頭のページの件数を保つ", async () => {
    const total = renderCounted({
      "": { decks: [deck("d1", "A")], has_next: true, total_count: 40 },
      d1: { decks: [deck("d2", "B")] },
    });
    await star("A");

    fireEvent.click(screen.getByRole("button", { name: "更に読み込む" }));
    await star("B");
    expect(total()).toBe(40);
  });

  it("件数を返さない上流では、分からないまま(一覧は出す)", async () => {
    const total = renderCounted({ "": { decks: [deck("d1", "A")] } });

    await star("A");
    expect(total()).toBeNull();
  });

  it("削除・アーカイブでデッキが外れたら、そのぶん減らす", async () => {
    const total = renderCounted({}, { initialDecks: { ...initialDecks, total_count: 2 } });

    fireEvent.click(await screen.findByRole("button", { name: "Aを外す" }));
    await waitFor(() => expect(total()).toBe(1));
  });
});

/*
 * 絞り込んで0件のとき、もう片方(利用中 ⇔ アーカイブ済み)に条件に合うデッキがあれば、そちらへ移る道を出す。
 */
describe("Decks の0件のときの、もう片方への案内", () => {
  const FILTER = "usage=used";

  // archived=true / false ごとに応答を決める
  function renderEmpty(
    other: unknown | Error,
    props: Partial<React.ComponentProps<typeof Decks>> = {},
  ) {
    const isArchived = props.isArchived ?? false;
    const fetchMock = vi.fn(async (url: string) => {
      const archived = new URL(url, "http://localhost").searchParams.get("archived") === "true";
      if (archived === isArchived) return Response.json({ decks: [], total_count: 0 });
      if (other instanceof Error) return new Response("error", { status: 500 });
      return Response.json(other);
    });
    vi.stubGlobal("fetch", fetchMock);
    const onSwitchStatus = vi.fn();
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <Decks
          userId="u1"
          isArchived={false}
          initialKizuna={{ decks: [] } as never}
          initialUsage={{ decks: [] } as never}
          isInitialFresh
          filterQuery={FILTER}
          onClearFilter={() => {}}
          onSwitchStatus={onSwitchStatus}
          {...props}
        />
      </SWRConfig>,
    );
    return { onSwitchStatus, urls: () => fetchMock.mock.calls.map(([url]) => url as string) };
  }

  it("アーカイブ済みに条件に合うデッキがあれば、件数と切り替えのボタンを出す", async () => {
    const { onSwitchStatus, urls } = renderEmpty({ decks: [deck("d9", "Z")], total_count: 3 });

    expect(await screen.findByText("条件に合うデッキはありません")).toBeTruthy();
    const button = await screen.findByRole("button", { name: "アーカイブ済みを見る" });
    expect(button.closest("div")?.textContent).toContain("アーカイブ済みのデッキには3件あります");
    // 同じ条件で、もう片方の先頭のページを1回だけ取る
    expect(urls().filter((url) => url.includes("archived=true"))).toEqual([
      `/api/decks?archived=true&cursor=&${FILTER}`,
    ]);

    fireEvent.click(button);
    expect(onSwitchStatus).toHaveBeenCalledTimes(1);
  });

  it("アーカイブ済みの一覧からは、利用中へ案内する", async () => {
    renderEmpty({ decks: [deck("d9", "Z")], total_count: 1 }, { isArchived: true });

    const button = await screen.findByRole("button", { name: "利用中を見る" });
    expect(button.closest("div")?.textContent).toContain("利用中のデッキには1件あります");
  });

  it("もう片方も0件なら、何も足さない(切り替えた先でも0件、という無駄足を踏ませない)", async () => {
    const { urls } = renderEmpty({ decks: [], total_count: 0 });

    await screen.findByText("条件に合うデッキはありません");
    await waitFor(() => expect(urls().some((url) => url.includes("archived=true"))).toBe(true));
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "アーカイブ済みを見る" })).toBeNull();
  });

  it("件数を返さない上流では、取れたぶんの数で出す(続きがあれば「以上」)", async () => {
    renderEmpty({ decks: [deck("d8", "Y"), deck("d9", "Z")], has_next: true });

    const button = await screen.findByRole("button", { name: "アーカイブ済みを見る" });
    expect(button.closest("div")?.textContent).toContain("2件以上あります");
  });

  it("確かめられなくても、0件の案内はそのまま出す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderEmpty(new Error("500"));

    await screen.findByText("条件に合うデッキはありません");
    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "条件をクリア" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "アーカイブ済みを見る" })).toBeNull();
  });

  it("切り替えの道が無い置き場(状態切替を出していない)では、確かめにも行かない", async () => {
    const { urls } = renderEmpty({ decks: [deck("d9", "Z")], total_count: 3 }, { onSwitchStatus: undefined });

    await screen.findByText("条件に合うデッキはありません");
    await act(async () => {});
    expect(urls().some((url) => url.includes("archived=true"))).toBe(false);
  });

  it("条件なしの0件では確かめない(登録の案内を出す場面)", async () => {
    const { urls } = renderEmpty({ decks: [deck("d9", "Z")], total_count: 3 }, { filterQuery: "" });

    await screen.findByRole("button", { name: "デッキを登録する" });
    await act(async () => {});
    expect(urls().some((url) => url.includes("archived=true"))).toBe(false);
    expect(screen.queryByRole("button", { name: "アーカイブ済みを見る" })).toBeNull();
  });
});
