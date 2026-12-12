// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SWRConfig } from "swr";

import UserStatHistoryChart from "@app/components/organisms/UserStat/UserStatHistoryChart";

// jsdom の canvas は getContext を持たず、chart.js はチャートを作れずに落ちる
vi.mock("react-chartjs-2", () => ({
  Line: () => null,
}));

// jsdom は ResizeObserver を持たない。HeroUI の Tabs が下線の位置を追うのに使う
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const HISTORY = {
  user_id: "u1",
  period: "3months",
  points: [
    { date: "2026-07-01", win_rate: 0.5, wins: 5, losses: 5, game_count: 10 },
    { date: "2026-08-01", win_rate: 0.6, wins: 6, losses: 4, game_count: 10 },
  ],
};

// 月ごとの推移が入った応答(シェアの可否を見るのに使う)
const HISTORY_WITH_MONTHS = {
  user_id: "u1",
  period: "3months",
  season: "",
  history: [
    { year_month: "2026-07", total_matches: 10, wins: 5, losses: 5, win_rate: 0.5 },
    { year_month: "2026-08", total_matches: 10, wins: 6, losses: 4, win_rate: 0.6 },
  ],
};

/* 勝率推移の取得だけ成否を制御する。デッキ一覧など選択肢用の取得は空で返す */
function stubFetch(responses: (typeof HISTORY | typeof HISTORY_WITH_MONTHS | null)[]) {
  let call = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/stat/history")) {
        const body = responses[Math.min(call, responses.length - 1)];
        call += 1;
        return body
          ? Response.json(body)
          : new Response('{"message":"error"}', { status: 500 });
      }
      return Response.json({ decks: [] });
    }),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("UserStatHistoryChart の取得失敗", () => {
  it("失敗を「データがありません」と区別して表示する", async () => {
    stubFetch([null]);
    render(<UserStatHistoryChart sectionTitle="月毎の勝率推移" userId="u1" championshipSeries={[]} />);

    await waitFor(() =>
      expect(screen.getByText("勝率の推移を取得できませんでした")).toBeTruthy(),
    );
    // 記録が無いわけではないので、データなしの文言は出さない
    expect(screen.queryByText("データがありません")).toBeNull();
  });

  it("「再読み込み」で取り直せる", async () => {
    stubFetch([null, HISTORY]);
    render(<UserStatHistoryChart sectionTitle="月毎の勝率推移" userId="u1" championshipSeries={[]} />);

    await waitFor(() =>
      expect(screen.getByText("勝率の推移を取得できませんでした")).toBeTruthy(),
    );

    fireEvent.click(screen.getByRole("button", { name: /再読み込み/ }));

    await waitFor(() =>
      expect(screen.queryByText("勝率の推移を取得できませんでした")).toBeNull(),
    );
  });
});

describe("UserStatHistoryChart のシェアボタン", () => {
  const shareButton = () => screen.getByRole("button", { name: "シェア" });

  it("推移があればシェアできる", async () => {
    stubFetch([HISTORY_WITH_MONTHS]);
    render(<UserStatHistoryChart sectionTitle="月毎の勝率推移" userId="u1" championshipSeries={[]} />);

    expect(screen.getByRole("heading", { name: "月毎の勝率推移" })).toBeTruthy();
    await waitFor(() => expect(shareButton().hasAttribute("disabled")).toBe(false));
  });

  it("取得に失敗したときは押させない", async () => {
    stubFetch([null]);
    render(<UserStatHistoryChart sectionTitle="月毎の勝率推移" userId="u1" championshipSeries={[]} />);

    await waitFor(() =>
      expect(screen.getByText("勝率の推移を取得できませんでした")).toBeTruthy(),
    );
    expect(shareButton().hasAttribute("disabled")).toBe(true);
  });
});

describe("UserStatHistoryChart のデッキセレクタ", () => {
  it("候補は選べるデッキ(記録の無いデッキも)から。選ぶと deck_id で集計し、期間を変えても選んだまま", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        urls.push(url);
        if (url === "/api/decks/selectable") {
          return Response.json([
            { id: "01KDECK0000000000000000002", name: "記録の無いデッキ", archived: false, pokemon_sprites: [] },
          ]);
        }
        if (url.includes("/stat/history")) return Response.json(HISTORY_WITH_MONTHS);
        return Response.json({ decks: [] });
      }),
    );

    // 前のテストの候補の取得結果が残らないよう、SWR のキャッシュを分ける
    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <UserStatHistoryChart sectionTitle="月毎の勝率推移" userId="u1" championshipSeries={[]} />
      </SWRConfig>,
    );

    const deckButton = () => screen.getByRole("button", { name: /^使用デッキ: / });
    fireEvent.click(deckButton());
    fireEvent.click(await screen.findByRole("option", { name: /記録の無いデッキ/ }));
    await waitFor(() =>
      expect(urls.some((url) => url.includes("/stat/history") && url.includes("deck_id=01KDECK0000000000000000002"))).toBe(true),
    );
    // 使用状況(deck-usage)は候補のためには取らない(以前は直近の月ごとに取っていた)
    expect(urls.some((url) => url.includes("/deck-usage"))).toBe(false);

    urls.length = 0;
    fireEvent.change(document.querySelector('select[name="user-stat-history-period"]')!, {
      target: { value: "6months" },
    });
    await waitFor(() =>
      expect(urls.some((url) => url.includes("/stat/history") && url.includes("period=6months"))).toBe(true),
    );
    expect(urls.filter((url) => url.includes("/stat/history")).every((url) => url.includes("deck_id=01KDECK0000000000000000002"))).toBe(true);
    expect(deckButton().textContent).toContain("記録の無いデッキ");
  });
});
