// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import UsedDeckCard from "@app/components/organisms/Deck/UsedDeckCard";
import { DeckGetByIdResponseType } from "@app/types/deck";

const deck = {
  id: "d1",
  archived_at: "0001-01-01T00:00:00Z",
} as unknown as DeckGetByIdResponseType;

const CREATE = "デッキのバージョンを作成しよう";
const SELECT = /使用したバージョンとして登録しよう/;

// 目に見える案内か(骨格は、見えない案内を inert の中に敷いている)
const shown = (text: string | RegExp) =>
  screen.queryAllByText(text).some((element) => !element.closest("[inert]"));

function renderCard(respond: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(respond));
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <UsedDeckCard deck={deck} deckcode={null} onSelectExistingVersion={vi.fn()} />
    </SWRConfig>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("UsedDeckCard: 使用したバージョンの登録されていない記録", () => {
  it("バージョン数が届くまでは案内を決めず、届いてから既存のものを選ぶ案内を出す", async () => {
    let arrive: (response: Response) => void = () => {};
    renderCard(() => new Promise((resolve) => (arrive = resolve)));
    expect(shown(CREATE)).toBe(false);
    expect(shown(SELECT)).toBe(false);

    arrive(new Response(JSON.stringify([{ id: "c1" }])));
    await vi.waitFor(() => expect(shown(SELECT)).toBe(true));
    expect(shown(CREATE)).toBe(false);
  });

  it("バージョンが1件も無ければ、作る案内を出す", async () => {
    renderCard(async () => new Response("[]"));
    await vi.waitFor(() => expect(shown(CREATE)).toBe(true));
  });

  it("バージョン数が取れなくても、骨格のままにはしない", async () => {
    renderCard(async () => new Response("{}", { status: 500 }));
    await vi.waitFor(() => expect(shown(CREATE)).toBe(true));
  });
});
