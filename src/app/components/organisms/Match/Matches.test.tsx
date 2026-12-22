// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RecordGetByIdResponseType } from "@app/types/record";
import { MatchGetResponseType } from "@app/types/match";

/*
 * 対戦の編集・詳細モーダルは、マウントすると相手のデッキ候補などの取得が走る。
 * ここで見たいのはパネルの状態(骨格 / 対戦一覧 / 0件 / 取得失敗)の描き分けなので、
 * 中身は出さない形に置き換える。
 */
// 編集モーダルは、開いたかだけ分かるようにする。メモの行の型を指定して開かれたときは、
// どの対戦をどの行で開いたかも出す
vi.mock("@app/components/organisms/Match/Modal/UpdateMatchModal", () => ({
  default: ({
    isOpen,
    match,
    focusMemoLine,
  }: {
    isOpen: boolean;
    match: { id: string } | null;
    focusMemoLine?: string | null;
  }) =>
    isOpen ? (
      <div>
        対戦の編集モーダル{focusMemoLine ? `(${match?.id}・${focusMemoLine})` : ""}
      </div>
    ) : null,
}));
vi.mock("@app/components/organisms/Match/Modal/DisplayMatchDetailModal", () => ({
  default: () => null,
}));
vi.mock("@app/components/organisms/Match/CreateMatchModalButton", () => ({
  default: () => <button>対戦結果を追加する</button>,
  useCreateMatchModal: () => ({ open: () => {}, modal: null }),
}));

const { default: Matches, restoreMatchOrder } = await import(
  "@app/components/organisms/Match/Matches"
);
type MatchesHandle = import("@app/components/organisms/Match/Matches").MatchesHandle;

const record = { id: "01M2J6M2XH8JVG6VZT4RF889TE" } as unknown as RecordGetByIdResponseType;

const match = {
  id: "m1",
  victory_flg: true,
  draw_flg: false,
  bo3_flg: false,
  group_match_flg: false,
  group_match_victory_flg: false,
  qualifying_round_flg: false,
  final_tournament_flg: false,
  default_victory_flg: false,
  default_defeat_flg: false,
  opponents_deck_info: "リザードンex",
  games: [{ go_first: true, your_prize_cards: 0, opponents_prize_cards: 0 }],
  pokemon_sprites: [],
  tags: [],
} as unknown as MatchGetResponseType;

type Overrides = Partial<React.ComponentProps<typeof Matches>>;

function renderMatches(overrides: Overrides = {}) {
  return render(
    <Matches
      record={record}
      matches={null}
      setMatches={vi.fn()}
      loading={false}
      enableCreateMatchModalButton={false}
      enableUpdateMatchModalButton={false}
      flat
      {...overrides}
    />,
  );
}

describe("Matches", () => {
  afterEach(() => cleanup());

  it("0件なら空状態を出す", () => {
    renderMatches({ matches: [] });

    expect(screen.getByText("対戦結果がありません")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "再読み込み" })).toBeNull();
  });

  it("取得に失敗したら、0件ではなく取り直せるエラーを出す", () => {
    renderMatches({ error: true, onRetry: vi.fn() });

    // 取得できていないだけの記録に「まだ何も無い」と言ってしまわない
    expect(screen.queryByText("対戦結果がありません")).toBeNull();
    expect(screen.getByText("対戦結果を取得できませんでした")).toBeTruthy();
    expect(screen.getByRole("button", { name: "再読み込み" })).toBeTruthy();
  });

  it("エラーの「再読み込み」で取り直す", () => {
    const onRetry = vi.fn();
    renderMatches({ error: true, onRetry });

    fireEvent.click(screen.getByRole("button", { name: "再読み込み" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("取り直し中もエラーを出したままにする", () => {
    renderMatches({ error: true, onRetry: vi.fn(), isRetrying: true, loading: true });

    // 骨格へ戻すと「エラー → 骨格 → エラー」と往復して見える
    expect(screen.getByText("対戦結果を取得できませんでした")).toBeTruthy();
  });

  it("対戦があれば一覧を出す", () => {
    renderMatches({ matches: [match] });

    expect(screen.getByText("リザードンex")).toBeTruthy();
    expect(screen.queryByText("対戦結果がありません")).toBeNull();
  });

  it("集計から外した対戦にだけ「集計対象外」を出す(不戦勝の行も)", () => {
    renderMatches({
      matches: [
        { ...match, id: "m1", opponents_deck_info: "数える相手" },
        { ...match, id: "m2", opponents_deck_info: "外した相手", ignore_stats_flg: true },
        { ...match, id: "m3", default_victory_flg: true, ignore_stats_flg: true },
      ],
    });

    const chips = screen.getAllByText("集計対象外");
    expect(chips).toHaveLength(2);
    // シェア画像には写さない(captureThemedPng が .capture-hide を取り除く)。
    // 記録ごと外したときのバナーをシェア画像に含めないのと同じ扱い
    for (const chip of chips) {
      expect(chip.closest(".capture-hide")).not.toBeNull();
    }
  });

  it("集計から外した対戦は、行とバッジを勝敗の色にしない(シェア画像では勝敗の色に戻す)", () => {
    renderMatches({
      matches: [
        { ...match, id: "m1", opponents_deck_info: "数える相手" },
        { ...match, id: "m2", opponents_deck_info: "外した相手", ignore_stats_flg: true },
      ],
    });

    // 勝敗のバッジ(どちらも勝ち)。1件目は緑、2件目は warning の色(引き分けの無彩色とも分ける)
    const [counted, ignored] = screen.getAllByText("W");
    expect(counted.className).toContain("text-success");
    expect(counted.dataset.captureClass).toBeUndefined();
    expect(ignored.className).not.toContain("success");
    expect(ignored.className).toContain("text-warning-700");
    expect(ignored.className).not.toContain("default");
    // 書き出し用には勝ちの色を持たせておく
    expect(ignored.dataset.captureClass).toContain("text-success");

    // 行の背景も同じ。外した行は緑のグラデーションを持たず、書き出し用にだけ持つ
    const ignoredRow = ignored.closest("[data-capture-class*='from-']") as HTMLElement | null;
    expect(ignoredRow).not.toBeNull();
    expect(ignoredRow!.className).not.toContain("from-success");
    expect(ignoredRow!.className).toContain("from-warning");
    expect(ignoredRow!.dataset.captureClass).toContain("from-success");
  });

  it("集計から外したチーム戦は、チームと個人のどちらのバッジも勝敗の色にしない", () => {
    renderMatches({
      matches: [
        {
          ...match,
          id: "m1",
          group_match_flg: true,
          group_match_victory_flg: true,
          victory_flg: false,
          ignore_stats_flg: true,
        },
      ],
    });

    const team = screen.getByText("W");
    const individual = screen.getByText("L");
    for (const badge of [team, individual]) {
      expect(badge.className).not.toMatch(/success|danger/);
    }
    expect(team.dataset.captureClass).toContain("text-success");
    expect(individual.dataset.captureClass).toContain("text-danger");
  });
});

/*
 * 並び替えの矢印は続けて押される。以前は押すたびに別々の PUT を送っていたので、届く順番が
 * 前後するとサーバには古い並びが残り、先のぶんが失敗すると画面だけ昔の並びへ戻っていた。
 */
describe("Matches の並び替え", () => {
  const useState = React.useState;
  const m = (id: string) => ({ ...match, id, opponents_deck_info: id }) as MatchGetResponseType;
  const ORDER_URL = `/api/records/${record.id}/matches/order`;

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // 一覧は親が持つ。並びをそのまま読めるよう、id の列を表示する
  function Harness({
    initial,
    handleRef,
  }: {
    initial: MatchGetResponseType[];
    handleRef?: React.Ref<MatchesHandle>;
  }) {
    const [matches, setMatches] = useState<MatchGetResponseType[] | null>(initial);

    return (
      <>
        <div data-testid="order">{(matches ?? []).map((x) => x.id).join(",")}</div>
        <Matches
          record={record}
          matches={matches}
          setMatches={setMatches}
          loading={false}
          enableCreateMatchModalButton={false}
          enableUpdateMatchModalButton
          flat
          handleRef={handleRef}
        />
      </>
    );
  }

  const order = () => screen.getByTestId("order").textContent;
  // n 番目(0 始まり)の対戦の「下に移動」
  const moveDown = (n: number) =>
    fireEvent.click(screen.getAllByRole("button", { name: "下に移動" })[n]);

  // PUT を受けた順に記録し、テストから 1 本ずつ応答を返せるようにする
  function stubOrderApi() {
    const requests: { ids: string[]; respond: (ok: boolean) => void }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (url: string, init?: RequestInit) =>
          new Promise<Response>((resolve) => {
            if (String(url) !== ORDER_URL) return resolve(new Response("[]"));

            const body = JSON.parse(String(init?.body)) as { matches: { id: string }[] };
            requests.push({
              ids: body.matches.map((x) => x.id),
              respond: (ok) => resolve(new Response("{}", { status: ok ? 200 : 500 })),
            });
          }),
      ),
    );

    return requests;
  }

  it("送信中に続けて押されたぶんは、終わってから最新の並びを 1 回で送る", async () => {
    const requests = stubOrderApi();
    render(<Harness initial={[m("a"), m("b"), m("c"), m("d")]} />);

    // a を 3 回続けて下へ(送信の完了を待たない)
    moveDown(0);
    moveDown(1);
    moveDown(2);

    // 画面はすぐ最新の並びになる
    expect(order()).toBe("b,c,d,a");
    // 送っているのは最初の 1 本だけ
    expect(requests.map((r) => r.ids.join(","))).toEqual(["b,a,c,d"]);

    await act(async () => requests[0].respond(true));

    // 途中の並び(b,c,a,d)は送らず、最新の並びを 1 回で送る
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].ids.join(",")).toBe("b,c,d,a");

    await act(async () => requests[1].respond(true));
    expect(order()).toBe("b,c,d,a");
    expect(requests).toHaveLength(2);
  });

  it("失敗したら、サーバが受け付けた最後の並びへ戻し、送信待ちのぶんも捨てる", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const requests = stubOrderApi();
    render(<Harness initial={[m("a"), m("b"), m("c")]} />);

    // 1 回目は通す
    moveDown(0);
    await act(async () => requests[0].respond(true));
    expect(order()).toBe("b,a,c");

    // 2 回目を送っている最中に 3 回目を押し、2 回目を失敗させる
    moveDown(1);
    moveDown(0);
    expect(order()).toBe("c,b,a");
    await act(async () => requests[1].respond(false));

    // 通った 1 回目の並びへ戻る(最初の a,b,c ではない)。送信待ちだった 3 回目は送らない
    await waitFor(() => expect(order()).toBe("b,a,c"));
    expect(requests).toHaveLength(2);
  });

  /*
   * 並び替えの PUT は押した時点の予選/決勝のしるしを持っている。送信中に編集でしるしを
   * 付け替えると、あとから届いた並び替えがサーバ側のしるしを古い値へ戻してしまう
   */
  // 対戦のボタン(相手のデッキ名の入った行)
  const matchButton = (deck: string) => screen.getByText(deck).closest("button")!;

  it("並び替えの送信中は、対戦の編集を開かない。終わったら開ける", async () => {
    const requests = stubOrderApi();
    render(<Harness initial={[m("a"), m("b")]} />);

    moveDown(0);
    expect(requests).toHaveLength(1);

    fireEvent.click(matchButton("a"));
    expect(screen.queryByText("対戦の編集モーダル")).toBeNull();

    await act(async () => requests[0].respond(true));

    fireEvent.click(matchButton("a"));
    expect(await screen.findByText("対戦の編集モーダル")).toBeTruthy();
  });

  /*
   * 「次に向けて」のカードの「次に試すことを書く」は、外(記録の詳細画面)から対戦の編集を開く。
   * 行を押したときと同じ決まりを通す。
   */
  it("外から、メモの行の型を指定して対戦の編集を開ける", async () => {
    stubOrderApi();
    const handleRef = React.createRef<MatchesHandle>();
    render(<Harness initial={[m("a"), m("b")]} handleRef={handleRef} />);

    act(() => handleRef.current!.openEdit("b", { memoLinePrefix: "次に試すこと：" }));

    expect(await screen.findByText("対戦の編集モーダル(b・次に試すこと：)")).toBeTruthy();
  });

  it("外から開いたあとに行を押して開くと、行の型は引き継がない", async () => {
    stubOrderApi();
    const handleRef = React.createRef<MatchesHandle>();
    render(<Harness initial={[m("a"), m("b")]} handleRef={handleRef} />);

    act(() => handleRef.current!.openEdit("b", { memoLinePrefix: "次に試すこと：" }));
    await screen.findByText("対戦の編集モーダル(b・次に試すこと：)");

    fireEvent.click(matchButton("a"));
    expect(await screen.findByText("対戦の編集モーダル")).toBeTruthy();
  });

  it("外からでも、並び替えの送信中と、一覧に無い対戦は開かない", async () => {
    const requests = stubOrderApi();
    const handleRef = React.createRef<MatchesHandle>();
    render(<Harness initial={[m("a"), m("b")]} handleRef={handleRef} />);

    act(() => handleRef.current!.openEdit("消した対戦", { memoLinePrefix: "次に試すこと：" }));
    expect(screen.queryByText(/対戦の編集モーダル/)).toBeNull();

    moveDown(0);
    expect(requests).toHaveLength(1);

    act(() => handleRef.current!.openEdit("a", { memoLinePrefix: "次に試すこと：" }));
    expect(screen.queryByText(/対戦の編集モーダル/)).toBeNull();

    await act(async () => requests[0].respond(true));
  });

  // 送信は 1 本ずつなので、返ってこない 1 本があると後から押したぶんも送られない
  it("並び替えの送信には待つ上限を付ける", async () => {
    stubOrderApi();
    render(<Harness initial={[m("a"), m("b")]} />);

    moveDown(0);

    const [, init] = vi.mocked(fetch).mock.calls.find(([url]) => String(url) === ORDER_URL)!;
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("失敗のあと、もう一度押せば送り直せる", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const requests = stubOrderApi();
    render(<Harness initial={[m("a"), m("b")]} />);

    moveDown(0);
    await act(async () => requests[0].respond(false));
    await waitFor(() => expect(order()).toBe("a,b"));

    moveDown(0);
    expect(requests).toHaveLength(2);
    await act(async () => requests[1].respond(true));
    expect(order()).toBe("b,a");
  });
});

describe("restoreMatchOrder", () => {
  const m = (id: string, extra: Partial<MatchGetResponseType> = {}) =>
    ({ ...match, id, ...extra }) as MatchGetResponseType;

  it("順番と、予選/決勝のしるしだけを戻す(送信中に直された中身は保つ)", () => {
    const confirmed = [m("a"), m("b", { qualifying_round_flg: true })];
    // b を上へ動かして予選のしるしが外れ、その間に a のメモが直された
    const current = [
      m("b", { qualifying_round_flg: false }),
      m("a", { memo: "直したメモ" } as Partial<MatchGetResponseType>),
    ];

    const restored = restoreMatchOrder(current, confirmed)!;

    expect(restored.map((x) => x.id)).toEqual(["a", "b"]);
    expect(restored[1].qualifying_round_flg).toBe(true);
    expect((restored[0] as unknown as { memo: string }).memo).toBe("直したメモ");
  });

  it("送信中に足された対戦は消さず、末尾に残す", () => {
    const restored = restoreMatchOrder([m("b"), m("new"), m("a")], [m("a"), m("b")])!;

    expect(restored.map((x) => x.id)).toEqual(["a", "b", "new"]);
  });

  it("一覧がまだ無ければ何もしない", () => {
    expect(restoreMatchOrder(null, [m("a")])).toBeNull();
  });
});
