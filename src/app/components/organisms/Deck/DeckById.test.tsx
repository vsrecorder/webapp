// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";

import DeckById from "@app/components/organisms/Deck/DeckById";

const sendGAEvent = vi.hoisted(() => vi.fn());

vi.mock("@next/third-parties/google", () => ({ sendGAEvent }));

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/decks/d1",
  useSearchParams: () => new URLSearchParams(),
}));

// ここで確かめるのは対戦成績まわりの出し分けだけ。下に並ぶ重い部品は外す
vi.mock("@app/components/organisms/Deck/DeckOpponentAnalysisPanel", () => ({
  default: () => null,
}));
vi.mock("@app/components/organisms/Record/Records", () => ({ default: () => null }));
vi.mock("@app/components/organisms/Deck/DeckCodeCard", () => ({ default: () => null }));
vi.mock("@app/components/organisms/Deck/DeckCardDetailRow", () => ({
  default: () => null,
}));
vi.mock("@app/components/organisms/Share/PanelShareModal", () => ({
  default: () => null,
}));
vi.mock("@app/components/organisms/Deck/Modal/UpdateDeckModal", () => ({
  default: () => null,
}));
vi.mock("@app/components/organisms/Deck/Modal/CreateDeckCodeModal", () => ({
  default: () => null,
}));
vi.mock("@app/components/organisms/Deck/Modal/DeleteDeckModal", () => ({
  default: () => null,
}));
vi.mock("@app/components/organisms/Deck/Modal/ArchiveDeckModal", () => ({
  default: () => null,
}));
vi.mock("@app/components/organisms/Deck/Modal/UnarchiveDeckModal", () => ({
  default: () => null,
}));
vi.mock("@app/components/molecules/KizunaDeckSprites", () => ({ default: () => null }));
vi.mock("@app/components/molecules/PinnedBar", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// jsdom は ResizeObserver を持たない。HeroUI の Tabs が下線の位置を追うのに使う
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const DECK = {
  id: "d1",
  name: "テストのデッキ",
  created_at: "2026-07-01T00:00:00+09:00",
  archived_at: "0001-01-01T00:00:00Z",
  pokemon_sprites: [],
  latest_deck_code: null,
};

const USAGE = {
  decks: [
    {
      deck_id: "d1",
      count: 20,
      wins: 11,
      losses: 9,
      win_rate: 0.55,
      game_count: 0,
      ignored_count: 0,
      default_match_count: 0,
      go_first_count: 0,
      go_first_rate: 0,
      go_first_win_rate: 0,
      go_second_count: 0,
      go_second_win_rate: 0,
    },
  ],
};

const NO_RECORDS = "まだ対戦記録がありません";
const USAGE_ERROR = "対戦成績を取得できませんでした";

/*
 * 対戦成績(deck-usage)の応答だけをテストから操る fetch スタブ。
 * respondUsage を呼ぶまで応答を返さないので、取得中の表示を確かめられる。
 */
function stubFetch() {
  let respondUsage: (res: Response) => void = () => {};
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = String(input);
      if (url.includes("/deck-usage")) {
        return new Promise<Response>((resolve) => (respondUsage = resolve));
      }
      if (url.includes("/deckcodes")) return Response.json([]);
      if (url.includes("/kizuna")) return Response.json({ decks: [] });
      if (url.includes("/api/decks/d1")) return Response.json(DECK);
      // 環境平均(weekly_usage)などは「引けなかった」で返す
      return new Response("{}", { status: 404 });
    }),
  );

  return {
    respondUsage: async (res: Response) => {
      await act(async () => {
        respondUsage(res);
      });
    },
  };
}

function renderDeck() {
  // SWR のキャッシュはテスト間で共有されるので、毎回切り離す
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <DeckById id="d1" valueMeterEnabled />
    </SWRConfig>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sendGAEvent.mockClear();
});

describe("DeckById の対戦成績", () => {
  it("取得が終わるまでは「まだ対戦記録がありません」を出さず、取れたら戦績を出す", async () => {
    const { respondUsage } = stubFetch();
    renderDeck();

    // デッキ本体が出た時点では、対戦成績はまだ届いていない
    await screen.findByText("テストのデッキ");
    expect(screen.getByText("対戦成績を読み込み中")).toBeTruthy();
    expect(screen.queryByText(NO_RECORDS)).toBeNull();
    // 件数 0 として価値メーターを出さない(計測も送らない)
    expect(screen.queryByText("価値メーター")).toBeNull();
    expect(sendGAEvent).not.toHaveBeenCalled();
    // 取得前の内容でシェア画像を作らせない
    expect(
      screen.getByRole("button", { name: "このデッキをシェアする" }),
    ).toHaveProperty("disabled", true);

    await respondUsage(Response.json(USAGE));

    await screen.findByText("11勝 9敗");
    expect(screen.queryByText(NO_RECORDS)).toBeNull();
    expect(
      screen.getByRole("button", { name: "このデッキをシェアする" }),
    ).toHaveProperty("disabled", false);

    // 計測は実際の対戦数で1回だけ送る(以前は取得前の 0 戦で送っていた)
    await waitFor(() => expect(sendGAEvent).toHaveBeenCalledTimes(1));
    expect(sendGAEvent).toHaveBeenCalledWith(
      "event",
      "value_meter_impression",
      expect.objectContaining({ record_count: 20, mode: "compare" }),
    );
  });

  it("対戦記録が無いデッキは、取得できてから「まだ対戦記録がありません」を出す", async () => {
    const { respondUsage } = stubFetch();
    renderDeck();

    await screen.findByText("テストのデッキ");
    expect(screen.queryByText(NO_RECORDS)).toBeNull();

    await respondUsage(Response.json({ decks: [] }));

    await screen.findByText(NO_RECORDS);
    await screen.findByText("価値メーター");
  });

  it("取得に失敗したら「記録が無い」とは言わず、取り直しを出す", async () => {
    const { respondUsage } = stubFetch();
    renderDeck();

    await screen.findByText("テストのデッキ");
    await respondUsage(new Response('{"message":"error"}', { status: 500 }));

    await screen.findByText(USAGE_ERROR);
    expect(screen.queryByText(NO_RECORDS)).toBeNull();
    // 0 戦として案内することになるので、価値メーターも出さない
    expect(screen.queryByText("価値メーター")).toBeNull();
    expect(
      screen.getByRole("button", { name: "このデッキをシェアする" }),
    ).toHaveProperty("disabled", true);

    // 再読み込みで取れたら戦績に差し替わる
    await act(async () => {
      screen.getByRole("button", { name: "再読み込み" }).click();
    });
    await respondUsage(Response.json(USAGE));

    await screen.findByText("11勝 9敗");
    expect(screen.queryByText(USAGE_ERROR)).toBeNull();
  });
});
