// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
