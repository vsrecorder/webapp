// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SWRConfig, type State } from "swr";

import DeckById from "@app/components/organisms/Deck/DeckById";

import { DeckDetailInitialDataType } from "@app/types/deck";
import { lastWeekValue } from "@app/utils/week";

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
  DeckCardDetailRowSkeleton: () => null,
}));
vi.mock("@app/components/organisms/Share/PanelShareModal", () => ({
  default: () => null,
}));
vi.mock("@app/components/organisms/Deck/Modal/CreateDeckCodeModal", () => ({
  default: ({ isOpen, deckcode }: { isOpen: boolean; deckcode: { code: string } | null }) =>
    isOpen ? <div>作成モーダル:{deckcode?.code ?? "元なし"}</div> : null,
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
 * holdEnv を立てるとスプライト付きのデッキを返し、環境平均(weekly_usage)も
 * respondEnv を呼ぶまで返さない(立てなければ「引けなかった」ですぐ返す)。
 */
function stubFetch({
  holdEnv = false,
  holdDeck = false,
}: { holdEnv?: boolean; holdDeck?: boolean } = {}) {
  let respondUsage: (res: Response) => void = () => {};
  let respondEnv: (res: Response) => void = () => {};
  let respondDeck: (res: Response) => void = () => {};
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = String(input);
      if (url.includes("/deck-usage")) {
        return new Promise<Response>((resolve) => (respondUsage = resolve));
      }
      if (holdEnv && url.includes("/deck_meta/weekly_usage")) {
        return new Promise<Response>((resolve) => (respondEnv = resolve));
      }
      if (url.includes("/deckcodes")) return Response.json([]);
      if (url.includes("/kizuna")) return Response.json({ decks: [] });
      if (holdDeck && url === "/api/decks/d1") {
        return new Promise<Response>((resolve) => (respondDeck = resolve));
      }
      if (url.includes("/api/decks/d1")) {
        return Response.json(
          holdEnv ? { ...DECK, pokemon_sprites: [{ id: "s1", position: 1 }] } : DECK,
        );
      }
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
    respondEnv: async (res: Response) => {
      await act(async () => {
        respondEnv(res);
      });
    },
    respondDeck: async (res: Response) => {
      await act(async () => {
        respondDeck(res);
      });
    },
  };
}

// cache には、以前の訪問で残った SWR のキャッシュを入れられる(既定は空)。
// initial はサーバで取った初期データ
function renderDeck(
  cache: Map<string, State> = new Map(),
  initial?: DeckDetailInitialDataType,
) {
  // SWR のキャッシュはテスト間で共有されるので、毎回切り離す
  return render(
    <SWRConfig value={{ provider: () => cache, dedupingInterval: 0 }}>
      <DeckById id="d1" valueMeterEnabled initial={initial} />
    </SWRConfig>,
  );
}

// 今週の月曜(useDeckEnvWinRate が見る「先週」と同じ計算)
const LAST_WEEK = lastWeekValue();

// サーバで取れた初期データ(スプライト s1 のデッキ・環境平均 50%)
const initialData = (renderId: string): DeckDetailInitialDataType =>
  ({
    renderId,
    deckUnavailable: false,
    deck: { ...DECK, pokemon_sprites: [{ id: "s1", position: 1 }] },
    kizuna: { user_id: "u1", max_level: 255, decks: [] },
    usage: USAGE,
    env: { week: LAST_WEEK, spriteKey: "s1", winRate: 0.5 },
  }) as unknown as DeckDetailInitialDataType;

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

    await screen.findByLabelText("20戦 11勝 9敗");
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

    await screen.findByLabelText("20戦 11勝 9敗");
    expect(screen.queryByText(USAGE_ERROR)).toBeNull();
  });

  /*
   * 環境平均は戦績より遅れて届く。待ってから価値メーターを出すと、後から割り込んで
   * 下のきずな以降を押し下げていた。戦績が届いた時点で出し、計測だけ環境平均を待つ。
   */
  it("価値メーターは環境平均を待たずに出し、計測は環境平均が届いてから送る", async () => {
    const { respondUsage, respondEnv } = stubFetch({ holdEnv: true });
    renderDeck();

    await screen.findByText("テストのデッキ");
    await respondUsage(Response.json(USAGE));

    // 環境平均はまだ届いていないが、カードは出ている
    await screen.findByText("十分な対戦数に到達 ・ 信頼できる勝率");
    expect(screen.getByText("同デッキの環境平均勝率")).toBeTruthy();
    expect(sendGAEvent).not.toHaveBeenCalled();

    // 引けなかった(圏外)ときは勝ち越しラインとの比較に替わり、そこで1回だけ送る
    await respondEnv(new Response("{}", { status: 404 }));

    await screen.findByText("勝ち越しライン");
    await waitFor(() => expect(sendGAEvent).toHaveBeenCalledTimes(1));
    expect(sendGAEvent).toHaveBeenCalledWith(
      "event",
      "value_meter_impression",
      expect.objectContaining({ record_count: 20, has_env: false, mode: "compare" }),
    );
  });

  it("環境平均が届いたら、同デッキの環境平均勝率との比較を出して計測に載せる", async () => {
    const { respondUsage, respondEnv } = stubFetch({ holdEnv: true });
    renderDeck();

    await screen.findByText("テストのデッキ");
    await respondUsage(Response.json(USAGE));
    await screen.findByText("十分な対戦数に到達 ・ 信頼できる勝率");

    // スプライト s1 のデッキが先週の環境に載っている(平均勝率 50%)
    await respondEnv(
      Response.json({
        decks: [{ fingerprint: "s1", count: 30, win_rate: 0.5, usage_rate: 1 }],
      }),
    );

    await screen.findByText("同デッキの環境平均勝率より");
    expect(screen.queryByText("勝ち越しライン")).toBeNull();
    await waitFor(() => expect(sendGAEvent).toHaveBeenCalledTimes(1));
    expect(sendGAEvent).toHaveBeenCalledWith(
      "event",
      "value_meter_impression",
      expect.objectContaining({ record_count: 20, has_env: true, mode: "compare" }),
    );
  });

  /*
   * 以前の訪問で残った戦績があると、まずそれで描画して裏で取り直す。記録を付けてから
   * 戻った直後は残っている対戦数が古いので、その値で計測を送ってはいけない。
   */
  it("手元に古い戦績が残っているときは、取り直しが済んでから新しい対戦数で計測を送る", async () => {
    const { respondUsage } = stubFetch();
    const stale = { ...USAGE.decks[0], count: 8, wins: 5, losses: 3 };
    renderDeck(
      new Map<string, State>([
        [
          "/api/users/u1/deck-usage?all_time=true&exclude_default_matches=true",
          { data: [stale] },
        ],
      ]),
    );

    // 残っていた戦績はすぐ出す(読み込み中にはしない)
    await screen.findByLabelText("8戦 5勝 3敗");
    expect(screen.queryByText("対戦成績を読み込み中")).toBeNull();
    await screen.findByText("価値メーター");
    // まだ取り直し中なので送らない(送ると 8 戦・meter で記録されてしまう)
    expect(sendGAEvent).not.toHaveBeenCalled();

    // 手元に値があるとき、SWR は取り直しを次のフレームまで遅らせる。要求が出るのを待つ
    await waitFor(() =>
      expect(
        vi.mocked(fetch).mock.calls.some((call) => String(call[0]).includes("/deck-usage")),
      ).toBe(true),
    );

    await respondUsage(Response.json(USAGE));

    await screen.findByLabelText("20戦 11勝 9敗");
    await waitFor(() => expect(sendGAEvent).toHaveBeenCalledTimes(1));
    expect(sendGAEvent).toHaveBeenCalledWith(
      "event",
      "value_meter_impression",
      expect.objectContaining({ record_count: 20, mode: "compare" }),
    );
  });

  /*
   * サーバで取った初期データがあれば、最初の描画から中身が出そろう。
   * 届くたびに高さが変わって下がずれる、ということ自体が起きない。
   */
  describe("サーバで取った初期データがあるとき", () => {
    it("最初の描画から戦績と価値メーターを出し、ブラウザからは取りに行かない", async () => {
      const fetchMock = vi.fn(async (input: string) => {
        void input;
        return Response.json([]);
      });
      vi.stubGlobal("fetch", fetchMock);

      renderDeck(new Map(), initialData("render-fresh"));

      // 待たずに出ている(読み込み中の形を挟まない)
      expect(screen.getByText("テストのデッキ")).toBeTruthy();
      expect(screen.getByLabelText("20戦 11勝 9敗")).toBeTruthy();
      expect(screen.getByText("同デッキの環境平均勝率より")).toBeTruthy();
      expect(screen.queryByText("対戦成績を読み込み中")).toBeNull();
      expect(screen.queryByText(NO_RECORDS)).toBeNull();
      expect(
        screen.getByRole("button", { name: "このデッキをシェアする" }),
      ).toHaveProperty("disabled", false);

      // 計測もその場で、サーバで取った値のまま送る
      await waitFor(() => expect(sendGAEvent).toHaveBeenCalledTimes(1));
      expect(sendGAEvent).toHaveBeenCalledWith(
        "event",
        "value_meter_impression",
        expect.objectContaining({ record_count: 20, has_env: true, mode: "compare" }),
      );

      // デッキ本体・戦績・きずな・環境平均は取りに行かない(バージョン一覧などは取る)
      const urls = fetchMock.mock.calls.map((call) => String(call[0]));
      expect(urls.filter((url) => url === "/api/decks/d1")).toEqual([]);
      expect(urls.filter((url) => url.includes("/deck-usage"))).toEqual([]);
      expect(urls.filter((url) => url.includes("/kizuna"))).toEqual([]);
      expect(urls.filter((url) => url.includes("/weekly_usage"))).toEqual([]);
    });

    it("戻る操作で使い回された初期データは先に出したうえで、デッキ本体と戦績を取り直す", async () => {
      // 1回目の表示でこの renderId を使い済みにする
      vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
      const first = renderDeck(new Map(), initialData("render-reused"));
      await waitFor(() => expect(sendGAEvent).toHaveBeenCalledTimes(1));
      first.unmount();
      sendGAEvent.mockClear();

      // 戻ってきた: 同じ renderId の初期データがもう一度渡ってくる。その間に記録が増えている
      const { respondUsage, respondDeck } = stubFetch({ holdDeck: true });
      const cache = new Map<string, State>();
      renderDeck(cache, initialData("render-reused"));

      // デッキ本体は使い回しの値を最初から出す(ページ全体を骨格にしない)
      expect(screen.getByText("テストのデッキ")).toBeTruthy();
      expect(screen.queryByTestId("deck-detail-skeleton")).toBeNull();
      // そのうえで取り直す(このページで編集した内容が古いまま出ないように)
      await waitFor(() =>
        expect(vi.mocked(fetch).mock.calls.some((call) => String(call[0]) === "/api/decks/d1")).toBe(
          true,
        ),
      );
      await respondDeck(
        Response.json({ ...DECK, name: "名前を変えたデッキ", pokemon_sprites: [{ id: "s1", position: 1 }] }),
      );
      await screen.findByText("名前を変えたデッキ");
      // 戦績は使い回しの値を先に出し、裏で取り直す。済むまで計測は送らない
      expect(screen.getByLabelText("20戦 11勝 9敗")).toBeTruthy();
      expect(sendGAEvent).not.toHaveBeenCalled();

      // 手元に値があるとき、SWR は取り直しを次のフレームまで遅らせる。要求が出るのを待つ
      await waitFor(() =>
        expect(
          vi.mocked(fetch).mock.calls.some((call) => String(call[0]).includes("/deck-usage")),
        ).toBe(true),
      );
      expect(sendGAEvent).not.toHaveBeenCalled();

      await respondUsage(
        Response.json({ decks: [{ ...USAGE.decks[0], count: 23, wins: 13, losses: 10 }] }),
      );

      await screen.findByLabelText("23戦 13勝 10敗");
      await waitFor(() => expect(sendGAEvent).toHaveBeenCalledTimes(1));
      expect(sendGAEvent).toHaveBeenCalledWith(
        "event",
        "value_meter_impression",
        expect.objectContaining({ record_count: 23 }),
      );
    });
  });

});

/*
 * 見せられないデッキ。ふつうはサーバの notFound() で止まるが、戻る操作やサーバ側の取得失敗の
 * あとにクライアントが取り直した結果でも、「表示できません」を出す(取得の失敗とは分ける)。
 */
describe("DeckById の見せられないデッキ", () => {
  function stubDeck(response: () => Response) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        const url = String(input);
        if (url === "/api/decks/d1") return response();
        if (url.includes("/deck-usage")) return Response.json(USAGE);
        if (url.includes("/kizuna")) return Response.json({ decks: [] });
        if (url.includes("/deckcodes")) return Response.json([]);
        return new Response("{}", { status: 404 });
      }),
    );
  }

  it.each([403, 404])("取得が %i なら、再読み込みではなく「表示できません」を出す", async (status) => {
    stubDeck(() => Response.json({ message: "x" }, { status }));
    renderDeck();

    await screen.findByText("このデッキは表示できません");
    expect(screen.queryByText("再読み込み")).toBeNull();
  });

  it("他人のデッキ(公開デッキ)は取れても出さない", async () => {
    stubDeck(() => Response.json({ ...DECK, user_id: "someone-else" }));
    renderDeck();

    await screen.findByText("このデッキは表示できません");
    expect(screen.queryByText("テストのデッキ")).toBeNull();
    expect(screen.queryByText("対戦分析")).toBeNull();
    expect(sendGAEvent).not.toHaveBeenCalled();
  });

  it("本人のデッキは出す", async () => {
    stubDeck(() => Response.json({ ...DECK, user_id: "u1" }));
    renderDeck();

    await screen.findByText("テストのデッキ");
    expect(screen.queryByText("このデッキは表示できません")).toBeNull();
  });
});

/*
 * 記録する・編集・その他(アーカイブ・削除)とページのURLのコピーは置かない
 * (デッキ一覧から開くモーダルで行う)。新しいバージョンの作成だけは「デッキ」のカードからできる。
 */
describe("DeckById の並び", () => {
  it("操作のボタンとページのURLのコピーは出さない", async () => {
    const { respondUsage } = stubFetch();
    renderDeck();
    await screen.findByText("テストのデッキ");
    await respondUsage(Response.json(USAGE));
    await screen.findByLabelText("20戦 11勝 9敗");

    for (const label of ["記録する", "編集", "その他"]) {
      expect(screen.queryByRole("button", { name: label })).toBeNull();
    }
    expect(screen.queryByText(/ページのURL/)).toBeNull();
    expect(screen.queryByText(/NFC/)).toBeNull();
  });

  it("デッキ名と対戦成績を先頭の1枚にまとめ、デッキ → 対戦分析 の順に並べる", async () => {
    const { respondUsage } = stubFetch();
    renderDeck();
    const name = await screen.findByRole("heading", { level: 1, name: "テストのデッキ" });
    await respondUsage(Response.json(USAGE));
    const record = await screen.findByLabelText("20戦 11勝 9敗");

    // デッキ名と戦績は同じカードの中にある
    const card = name.closest("[data-testid='deck-summary-card']");
    expect(card).toBeTruthy();
    expect(card?.contains(record)).toBe(true);

    const after = (a: Element, b: Element) =>
      !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const deckHeading = screen.getByText("デッキ");
    expect(after(record, deckHeading)).toBe(true);
    expect(after(deckHeading, screen.getByText("対戦分析"))).toBe(true);
  });
});

/*
 * 「デッキ」のカードから新しいバージョンを作る。モーダルには、選んでいるバージョンを
 * 元(差分・タグ・アイコンの引き継ぎ元)として渡す。
 */
describe("DeckById の新しいバージョンの作成", () => {
  const version = (id: string, code: string) => ({
    id,
    code,
    created_at: "2026-12-01T12:00:00+09:00",
    deck_id: "d1",
    memo: "",
    tags: [],
    pokemon_sprites: [],
  });
  const V2 = version("c2", "code-2");
  const V1 = version("c1", "code-1");

  // renderId は1回ずつ変える。同じものを使うと「戻る操作での使い回し」と見なされ、取り直しが走る
  let renders = 0;
  function renderVersions(deck: object, deckcodes: object[]) {
    vi.stubGlobal(
      "fetch",
      // バージョンごとの戦績・相手デッキの分析など。ここでは中身を見ないので「取れなかった」で返す
      vi.fn(async () => new Response("{}", { status: 404 })),
    );
    renderDeck(new Map(), {
      ...initialData(`render-create-${++renders}`),
      deck: { ...DECK, ...deck },
      deckcodes,
    } as unknown as DeckDetailInitialDataType);
  }
  const click = (name: string | RegExp) =>
    act(async () => screen.getByRole("button", { name }).click());

  it("選んでいるバージョンを元に、作成のモーダルを開く", async () => {
    renderVersions({ latest_deck_code: V2 }, [V2, V1]);
    expect(screen.queryByText(/作成モーダル/)).toBeNull();

    await click(/Ver\.1/);
    await click("このバージョンから新しく作成");

    expect(screen.getByText("作成モーダル:code-1")).toBeTruthy();
  });

  it("最新を選んでいるときは、最新を元に開く", async () => {
    renderVersions({ latest_deck_code: V2 }, [V2, V1]);

    await click("このバージョンから新しく作成");

    expect(screen.getByText("作成モーダル:code-2")).toBeTruthy();
  });
});
