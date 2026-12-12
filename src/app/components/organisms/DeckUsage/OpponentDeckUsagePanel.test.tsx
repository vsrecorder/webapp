// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";

import OpponentDeckUsagePanel from "@app/components/organisms/DeckUsage/OpponentDeckUsagePanel";

import { EnvironmentType } from "@app/types/environment";

// jsdom の canvas は getContext を持たず、chart.js はチャートを作れずに落ちる
vi.mock("react-chartjs-2", () => ({
  Pie: () => null,
}));

// jsdom は ResizeObserver を持たない。HeroUI の Tabs が下線の位置を追うのに使う
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const ENVIRONMENTS: EnvironmentType[] = [
  {
    id: "env1",
    title: "環境A",
    from_date: new Date("2026-01-01"),
    to_date: new Date("2026-06-30"),
  },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("OpponentDeckUsagePanel の取得失敗", () => {
  it("失敗を「記録がまだありません」と区別して表示する", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/opponent-deck-usage")) {
          return new Response('{"message":"error"}', { status: 500 });
        }
        // 自分のデッキ一覧・最も古い記録日など、本筋でない取得は空で返す
        return new Response("{}", { status: 404 });
      }),
    );

    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <OpponentDeckUsagePanel
          userId="u1"
          environments={ENVIRONMENTS}
          currentEnvironmentId="env1"
          standardRegulations={[]}
          championshipSeries={[]}
          sectionTitle="対戦相手のデッキ分析"
        />
      </SWRConfig>,
    );

    await waitFor(() =>
      expect(
        screen.getByText("対戦相手のデッキ分析を取得できませんでした"),
      ).toBeTruthy(),
    );
    expect(screen.queryByText(/対戦記録がまだありません/)).toBeNull();
    // 中身が無い状態でシェア画像を作らせない
    expect(screen.getByRole("button", { name: /シェア/ }).hasAttribute("disabled")).toBe(
      true,
    );
  });
});

describe("OpponentDeckUsagePanel の自分のデッキ", () => {
  it("候補は選べるデッキ(記録の無いデッキも)から。選ぶと deck_id で集計し、期間を変えても選んだまま", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        urls.push(url);
        if (url === "/api/decks/selectable") {
          return Response.json([
            { id: "01KDECK0000000000000000002", name: "記録の無いデッキ", archived: false, pokemon_sprites: [] },
            { id: "01KDECK0000000000000000001", name: "アーカイブしたデッキ", archived: true, pokemon_sprites: [] },
          ]);
        }
        if (url.includes("/opponent-deck-usage")) {
          return Response.json({ user_id: "u1", total_matches: 0, decks: [] });
        }
        return new Response("{}", { status: 404 });
      }),
    );

    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <OpponentDeckUsagePanel
          userId="u1"
          environments={ENVIRONMENTS}
          currentEnvironmentId="env1"
          standardRegulations={[]}
          championshipSeries={[]}
          sectionTitle="対戦相手のデッキ分析"
        />
      </SWRConfig>,
    );

    const deckButton = () => screen.getByRole("button", { name: /^使用デッキ: / });
    fireEvent.click(deckButton());
    fireEvent.click(await screen.findByRole("option", { name: /記録の無いデッキ/ }));
    await waitFor(() =>
      expect(urls.some((url) => url.includes("/opponent-deck-usage") && url.includes("deck_id=01KDECK0000000000000000002"))).toBe(true),
    );
    // 使用状況(deck-usage)は候補のためには取らない
    expect(urls.some((url) => url.includes("/deck-usage?"))).toBe(false);

    // 期間を「月次」に変えても、選んだデッキで集計し続ける
    urls.length = 0;
    fireEvent.click(screen.getByRole("tab", { name: "月次" }));
    await waitFor(() =>
      expect(urls.some((url) => url.includes("/opponent-deck-usage") && url.includes("year_month="))).toBe(true),
    );
    expect(urls.filter((url) => url.includes("/opponent-deck-usage")).every((url) => url.includes("deck_id=01KDECK0000000000000000002"))).toBe(true);
    expect(deckButton().textContent).toContain("記録の無いデッキ");
  });
});
