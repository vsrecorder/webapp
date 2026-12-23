// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import PartnerDeckLink from "@app/components/molecules/PartnerDeckLink";

import { PartnerDeckType } from "@app/types/partner_deck";
import { FAVORITE_DECK_CARD_CLASS } from "@app/utils/favoriteDeckClass";

const partner: PartnerDeckType = {
  id: "d1",
  name: "リザードンex",
  pokemon_sprites: [
    { id: "0006", position: 1 },
    { id: "0018", position: 2 },
  ] as PartnerDeckType["pokemon_sprites"],
  level: 120,
  favorited: false,
};

function stubFetch(responses: { decks: () => Response; kizuna: () => Response }) {
  const fetchMock = vi.fn(async (url: string) =>
    url.includes("/kizuna") ? responses.kizuna() : responses.decks(),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PartnerDeckLink", () => {
  it("サーバで取れていれば、取りに行かずにデッキ詳細へのリンクと灯火を出す", () => {
    const fetchMock = stubFetch({
      decks: () => Response.json([]),
      kizuna: () => Response.json({ decks: [] }),
    });

    const { container } = render(<PartnerDeckLink userId="u1" initial={partner} />);

    expect(screen.getByRole("link").getAttribute("href")).toBe("/decks/d1");
    expect(screen.getByText("相棒デッキ")).toBeTruthy();
    expect(screen.getByText("リザードンex")).toBeTruthy();
    expect(screen.getByRole("link").textContent).toContain("心を許している");
    expect(container.querySelectorAll("img")).toHaveLength(2);
    expect(container.querySelector("span[aria-hidden].rounded-full")).not.toBeNull();
    expect(container.querySelector("span[aria-hidden].rounded-full")).not.toBeNull();
    expect(container.querySelectorAll(".kizuna-bob")).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("きずなLv.が50未満なら灯火をともさない", () => {
    const { container } = render(
      <PartnerDeckLink userId="u1" initial={{ ...partner, level: 49 }} />,
    );

    expect(container.querySelectorAll("img")).toHaveLength(2);
    expect(container.querySelector("span[aria-hidden].rounded-full")).toBeNull();
  });

  it("お気に入りのデッキには、デッキ一覧と同じ枠を付ける", () => {
    const { rerender } = render(
      <PartnerDeckLink key="a" userId="u1" initial={{ ...partner, favorited: true }} />,
    );
    expect(screen.getByRole("link").className).toContain(FAVORITE_DECK_CARD_CLASS);

    rerender(<PartnerDeckLink key="b" userId="u1" initial={partner} />);
    expect(screen.getByRole("link").className).not.toContain(FAVORITE_DECK_CARD_CLASS);
  });

  it("きずなLv.が取れなかったときは、きずなの行を出さない", () => {
    render(<PartnerDeckLink userId="u1" initial={{ ...partner, level: null }} />);

    expect(screen.getByText("リザードンex")).toBeTruthy();
    expect(screen.getByRole("link").textContent).not.toContain("きずなLv.");
  });

  it("利用中のデッキが無い(null)なら、取りに行かず何も出さない", () => {
    const fetchMock = stubFetch({
      decks: () => Response.json([]),
      kizuna: () => Response.json({ decks: [] }),
    });

    const { container } = render(<PartnerDeckLink userId="u1" initial={null} />);

    expect(container.innerHTML).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("サーバで取れなかったとき(undefined)は自分で取り、きずなLv.が最も高いデッキを出す", async () => {
    stubFetch({
      decks: () =>
        Response.json([
          { id: "d1", name: "A", favorited_at: "0001-01-01T00:00:00Z", pokemon_sprites: [] },
          { id: "d2", name: "B", favorited_at: "0001-01-01T00:00:00Z", pokemon_sprites: [] },
        ]),
      kizuna: () =>
        Response.json({
          decks: [
            { deck_id: "d1", level: 10, metrics: [] },
            { deck_id: "d2", level: 80, metrics: [] },
          ],
        }),
    });

    render(<PartnerDeckLink userId="u1" />);

    expect((await screen.findByRole("link")).getAttribute("href")).toBe("/decks/d2");
  });

  it("取得に失敗したら何も出さない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubFetch({
      decks: () => new Response(null, { status: 502 }),
      kizuna: () => new Response(null, { status: 502 }),
    });

    const { container } = render(<PartnerDeckLink userId="u1" />);

    await waitFor(() => expect(container.innerHTML).toBe(""));
  });
});
