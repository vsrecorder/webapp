// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import Decks from "@app/components/organisms/Deck/Decks";

import { DeckGetResponseType } from "@app/types/deck";

// 捨てる処理はサーバーアクションを呼ぶので、呼んだことだけを見る
const { refreshPrefetchedPages } = vi.hoisted(() => ({ refreshPrefetchedPages: vi.fn() }));
vi.mock("@app/utils/routerCacheClient", () => ({ refreshPrefetchedPages }));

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
