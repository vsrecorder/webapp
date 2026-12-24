// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import useSWR, { mutate } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_TOKENS_SWR_KEY, musePrompt } from "@app/utils/apiToken";
import ApiTokenCard from "@app/components/organisms/User/ApiTokenCard";

import { ApiTokenGetResponseType, ApiTokenType } from "@app/types/api_token";
import { isPageReloadHeld } from "@app/utils/pageReloadHold";
import { SERVER_SNAPSHOT_FRESH_MS, resetServerSnapshotsForTest } from "@app/utils/serverSnapshot";

// 完了・失敗の通知(addToast)だけを差し替える。他の HeroUI の部品は本物を使う
const addToast = vi.hoisted(() =>
  vi.fn<(props: { title?: unknown; description?: unknown }) => string>(() => "toast-1"),
);
vi.mock("@heroui/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@heroui/react")>()),
  addToast,
}));
const toasts = () => addToast.mock.calls.map(([props]) => props);

const sendGAEvent = vi.hoisted(() => vi.fn());
vi.mock("@next/third-parties/google", () => ({ sendGAEvent }));

// ルータキャッシュの描画結果を新しくする router.refresh() が呼ばれたかだけを見る
const routerRefresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: routerRefresh }) }));

const MCP_URL = "https://vsrecorder.test/api/v1beta/mcp";
// 一覧の行のキー名だけを探す(つなぎ方のタブにも「Muse」がある)
const TOKEN_NAME = { selector: "span.truncate" };
const PLAINTEXT = "vsr_pat_" + "k".repeat(39) + "Ab3d";

const token = (overrides: Partial<ApiTokenType> = {}): ApiTokenType => ({
  id: "01KZNTTDTF88D814T7GQHGYNTX",
  name: "Muse",
  token_hint: "Ab3d",
  created_at: "2026-12-11T12:00:00+09:00",
  expires_at: "2027-03-11T12:00:00+09:00",
  expired: false,
  last_used_at: null,
  ...overrides,
});

const list = (overrides: Partial<ApiTokenGetResponseType> = {}): ApiTokenGetResponseType => ({
  enabled: true,
  limit: 5,
  api_tokens: [],
  ...overrides,
});

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

type ServerState = { server: ApiTokenGetResponseType };
type Handler = (
  method: string,
  path: string,
  body: unknown,
  state: ServerState,
) => Response | Promise<Response> | undefined;

/*
 * fetch を差し替える。カードはマウント直後と変更のあとに一覧(GET /api/api_tokens)を取り直すので、
 * 一覧の GET は既定で「サーバの今の一覧」(server)を返す。handler が undefined を返さなかった
 * ものだけ、そちらを使う。返り値の calls は、一覧の GET を除いた呼び出し(発行・無効化)。
 */
function stubFetch(server: ApiTokenGetResponseType, handler?: Handler) {
  const state: ServerState = { server };
  const calls: { method: string; path: string; body: unknown }[] = [];
  const gets = { count: 0 };
  // 発行・無効化の要求に、待つ上限(signal)が付いていたか
  const signals: (AbortSignal | null | undefined)[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const path = String(input);
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      const isList = method === "GET" && path === "/api/api_tokens";
      if (isList) gets.count++;
      else {
        calls.push({ method, path, body });
        signals.push(init?.signal);
      }

      const custom = handler?.(method, path, body, state);
      if (custom !== undefined) return custom;
      if (isList) return json(state.server);
      throw new Error(`unexpected fetch: ${method} ${path}`);
    }),
  );
  return { state, calls, gets, signals };
}

// サーバが渡す一覧(initial)と、取り直したときにサーバが返す一覧を同じにして描画する
function renderCard(initial: ApiTokenGetResponseType, handler?: Handler, openedMcpUrl = false) {
  const stub = stubFetch(initial, handler);
  const view = render(<ApiTokenCard initial={initial} mcpUrl={MCP_URL} openedMcpUrl={openedMcpUrl} />);
  return { ...stub, ...view };
}

// AbortSignal.timeout の時間切れで fetch が投げるもの。ブラウザでは DOMException(Error を継ぐ)だが、
// jsdom の DOMException は Error を継がないので、名前だけ合わせた Error で代える
const timeoutError = () => Object.assign(new Error("signal timed out"), { name: "TimeoutError" });

const issueButton = () => screen.queryByRole("button", { name: "アクセスキーを発行する" });
const rows = () =>
  screen
    .queryAllByRole("listitem", { hidden: true })
    .filter((li) => li.closest('ul[aria-label="アクセスキーの一覧"]'));
const rowTexts = () => rows().map((li) => li.textContent ?? "");

// 発行が通る上流。発行したキーは、以後の一覧にも入る
const issuing: Handler = (method, _path, body, state) => {
  if (method !== "POST") return undefined;
  const created = token({ name: (body as { name: string }).name.trim() });
  state.server = { ...state.server, api_tokens: [...state.server.api_tokens, created] };
  return json({ ...created, token: PLAINTEXT }, 201);
};

// 無効化が通る上流。無効にしたキーは、以後の一覧から消える
const revoking: Handler = (method, path, _body, state) => {
  if (method !== "DELETE") return undefined;
  const id = path.split("/").pop();
  state.server = {
    ...state.server,
    api_tokens: state.server.api_tokens.filter((t) => t.id !== id),
  };
  return new Response(null, { status: 204 });
};

// vitest.config.ts は globals を有効にしていないため、明示的に消す
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  addToast.mockClear();
  sendGAEvent.mockClear();
  routerRefresh.mockClear();
  resetServerSnapshotsForTest();
});

describe("ApiTokenCard: 出すかどうか", () => {
  it("機能が無効でキーも無ければ、何も出さない", () => {
    const { container } = renderCard(list({ enabled: false, limit: 0 }));

    // 告知の前に画面だけ先に反映されても、欄が見えない
    expect(container.childElementCount).toBe(0);
  });

  it("有効なら、キーが無くても発行のボタンを出す", () => {
    renderCard(list());

    expect(screen.getByText("AI エージェント連携")).toBeTruthy();
    expect(issueButton()).toBeTruthy();
    expect(screen.queryByRole("list", { name: "アクセスキーの一覧" })).toBeNull();
  });

  it("無効でもキーがあれば一覧は出し、発行のボタンは出さない", () => {
    renderCard(list({ enabled: false, api_tokens: [token()] }));

    expect(screen.getByText(/一時的に停止しています/)).toBeTruthy();
    expect(screen.getByText("Muse", TOKEN_NAME)).toBeTruthy();
    expect(screen.getByRole("button", { name: "「Muse」を無効にする" })).toBeTruthy();
    expect(issueButton()).toBeNull();
  });

  it("サーバ側で取れなかったときは自分で取り、取れるまで何も出さない", async () => {
    const { gets } = stubFetch(list({ api_tokens: [token()] }));

    const { container } = render(<ApiTokenCard initial={null} mcpUrl={MCP_URL} />);
    expect(container.childElementCount).toBe(0);

    await screen.findByText("Muse", TOKEN_NAME);
    // 取りに行くのは1回だけ(マウント直後の取り直しと重ねない)
    expect(gets.count).toBe(1);
  });

  it("取得に失敗したら再取得のボタンを出し、押すと取り直す", async () => {
    let fail = true;
    stubFetch(list({ api_tokens: [token()] }), (method) =>
      method === "GET" && fail ? json({ error: "x" }, 500) : undefined,
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(<ApiTokenCard initial={null} mcpUrl={MCP_URL} />);

    await screen.findByText("AI エージェント連携の取得に失敗しました");

    fail = false;
    fireEvent.click(screen.getByRole("button", { name: /再/ }));

    await screen.findByText("Muse", TOKEN_NAME);
  });
});

/*
 * サーバが渡した一覧(initial)は、ページの描画結果ごと Next のルータキャッシュに残る。
 * ブラウザの「戻る」で古い描画結果が出ても、一覧は今の内容に追いつかせる。
 */
describe("ApiTokenCard: 一覧の鮮度", () => {
  /*
   * 対戦メモの案内(molecules/MatchMemoHint)は、キーの一覧を SWR に10分持つ。発行・無効化のあとに
   * 取り直させないと、無効にしたあとも「キーあり」の案内が、発行したあとも「キーなし」の案内が出る。
   */
  it("無効にしたら、対戦メモの案内が持つキーの一覧も取り直させる", async () => {
    let serverTokens = [token()];
    const fetched = vi.fn(async () => list({ api_tokens: serverTokens }));
    // 案内と同じ持ち方(10分は取り直さない)
    function Hint() {
      const { data } = useSWR(API_TOKENS_SWR_KEY, fetched, {
        revalidateOnFocus: false,
        dedupingInterval: 10 * 60 * 1000,
      });

      return <span data-testid="hint">{data ? data.api_tokens.length : "-"}</span>;
    }

    const initial = list({ api_tokens: [token()] });
    stubFetch(initial, (method, path, body, state) => {
      if (method === "DELETE") serverTokens = [];

      return revoking(method, path, body, state);
    });
    render(
      <>
        <Hint />
        <ApiTokenCard initial={initial} mcpUrl={MCP_URL} />
      </>,
    );
    await waitFor(() => expect(screen.getByTestId("hint").textContent).toBe("1"));
    expect(fetched).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "「Muse」を無効にする" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "無効にする" }));

    await waitFor(() => expect(screen.getByTestId("hint").textContent).toBe("0"));
    expect(fetched).toHaveBeenCalledTimes(2);

    // SWR の既定のキャッシュはテストをまたいで残るので空に戻す
    await mutate(API_TOKENS_SWR_KEY, undefined, { revalidate: false });
  });

  it("渡された一覧をまず出し、マウント直後に裏で取り直して差し替える", async () => {
    // 戻る操作で、発行する前の描画結果(0本)が出た状態。サーバには1本ある
    const { gets } = stubFetch(list({ api_tokens: [token()] }));

    render(<ApiTokenCard initial={list()} mcpUrl={MCP_URL} />);

    // 取り直しを待たずに、渡された一覧で出す(欄を出すかどうかが最初の描画で決まる)
    expect(issueButton()).toBeTruthy();

    await screen.findByText("Muse", TOKEN_NAME);
    expect(gets.count).toBe(1);
  });

  it("古い描画結果に残っていた、無効にしたキーを消す", async () => {
    stubFetch(list());

    render(<ApiTokenCard initial={list({ api_tokens: [token()] })} mcpUrl={MCP_URL} />);
    expect(screen.getByText("Muse", TOKEN_NAME)).toBeTruthy();

    await waitFor(() => expect(screen.queryByText("Muse", TOKEN_NAME)).toBeNull());
  });

  it("裏の取り直しが失敗しても、渡された一覧を出したままにする", async () => {
    stubFetch(list(), (method) => (method === "GET" ? json({ error: "x" }, 500) : undefined));
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(<ApiTokenCard initial={list({ api_tokens: [token()] })} mcpUrl={MCP_URL} />);

    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(screen.getByText("Muse", TOKEN_NAME)).toBeTruthy();
    expect(screen.queryByText(/取得に失敗しました/)).toBeNull();
  });

  it("先に走っていた取り直しが、無効化のあとで古い一覧を持って返っても上書きしない", async () => {
    // マウント直後の取り直しだけ、応答を手で遅らせる(遅い回線)
    let releaseFirst: (response: Response) => void = () => {};
    let first = true;
    const { gets } = renderCard(list({ api_tokens: [token()] }), (method, path, body, state) => {
      if (method === "GET" && first) {
        first = false;
        return new Promise<Response>((resolve) => {
          releaseFirst = resolve;
        });
      }
      return revoking(method, path, body, state);
    });

    fireEvent.click(screen.getByRole("button", { name: "「Muse」を無効にする" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "無効にする" }));
    await waitFor(() => expect(rowTexts()).toHaveLength(0));
    await waitFor(() => expect(gets.count).toBe(2));

    // 無効にする前の一覧(1本)が、いまごろ届く
    releaseFirst(json(list({ api_tokens: [token()] })));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(rowTexts()).toHaveLength(0);
  });
});

/*
 * サーバがたったいま取った一覧だと分かるときは、マウント直後の取り直しを省く
 * (ページを開くたびに、サーバ側とブラウザ側で一覧を2回取っていた)。
 * 上の「一覧の鮮度」は、取った時刻が渡されないとき(見分けが付かないとき)の動き。
 */
describe("ApiTokenCard: 取りたての一覧は取り直さない", () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
  const card = (initial: ApiTokenGetResponseType, fetchedAt: number | null) => (
    <ApiTokenCard initial={initial} initialFetchedAt={fetchedAt} mcpUrl={MCP_URL} />
  );

  it.each([
    ["欄が出ない利用者(無効・キーなし)", list({ enabled: false })],
    ["欄が出る利用者", list({ api_tokens: [token()] })],
  ])("%s: サーバがたったいま取った一覧なら、もう一度は取らない", async (_label, initial) => {
    const { gets } = stubFetch(initial);

    render(card(initial, Date.now()));
    await settle();

    expect(gets.count).toBe(0);
  });

  it("同じ描画結果が使い回されたとき(「戻る」・15 秒以内のリンク)は、取り直して差し替える", async () => {
    const before = list({ api_tokens: [token({ name: "古い一覧のキー" })] });
    const fetchedAt = Date.now();
    const { gets, state } = stubFetch(before);

    // 最初に開いたとき(取りたて)
    const first = render(card(before, fetchedAt));
    await settle();
    expect(gets.count).toBe(0);

    // 別のページへ移り、その間にキーを無効にした(ほかのタブなど)
    first.unmount();
    state.server = list();

    // 戻ってきた。ルータキャッシュは、前と同じ描画結果(同じ時刻)を渡す
    render(card(before, fetchedAt));
    expect(rowTexts()).toHaveLength(1);

    await waitFor(() => expect(rowTexts()).toHaveLength(0));
    expect(gets.count).toBe(1);
  });

  it("開いている間に router.refresh() で差し替わった一覧も、あとで使い回されたら取り直す", async () => {
    const initial = list();
    const { gets } = stubFetch(initial);
    const first = Date.now() - 2_000;
    const refreshed = Date.now();

    const view = render(card(initial, first));
    await settle();
    // 発行・無効化のあとの router.refresh() で、サーバが取り直した一覧が渡ってくる(マウントはしたまま)
    view.rerender(card(initial, refreshed));
    await settle();
    expect(gets.count).toBe(0);

    // 別のページへ移って戻る。ルータキャッシュは、差し替わったあとの描画結果を渡す
    view.unmount();
    render(card(initial, refreshed));

    await waitFor(() => expect(gets.count).toBe(1));
  });

  it("初めて使う描画結果でも、取った時刻が古ければ取り直す(先読みされて残っていたもの)", async () => {
    const initial = list();
    const { gets } = stubFetch(initial);

    render(card(initial, Date.now() - SERVER_SNAPSHOT_FRESH_MS - 1_000));

    await waitFor(() => expect(gets.count).toBe(1));
  });

  it("取った時刻が分からなければ、これまでどおり取り直す", async () => {
    const initial = list();
    const { gets } = stubFetch(initial);

    render(card(initial, null));

    await waitFor(() => expect(gets.count).toBe(1));
  });

  it("マウント直後に取り直さなくても、発行のあとは一覧を取り直す", async () => {
    const initial = list();
    const { gets } = stubFetch(initial, issuing);
    render(card(initial, Date.now()));
    await settle();
    expect(gets.count).toBe(0);

    fireEvent.click(issueButton()!);
    fireEvent.change(await screen.findByLabelText(/名前/), { target: { value: "Muse" } });
    fireEvent.click(screen.getByRole("button", { name: "発行" }));
    await screen.findByText("アクセスキーを発行しました");

    await waitFor(() => expect(gets.count).toBe(1));
    expect(rowTexts()).toHaveLength(1);
  });
});

describe("ApiTokenCard: 一覧", () => {
  it("名前と、作成日・有効期限・最終利用・キーの末尾をラベル付きで出し、キーそのものは出さない", () => {
    renderCard(
      list({
        api_tokens: [
          token(),
          token({
            id: "01KZNTTDTF88D814T7GQHGYNTY",
            name: "家の Claude",
            token_hint: "Zz9_",
            last_used_at: "2026-12-12T08:30:00+09:00",
          }),
        ],
      }),
    );

    expect(rowTexts()).toHaveLength(2);
    // ラベルと値の組(dt・dd)で確かめる。並びが崩れて値が別のラベルに付くと落ちる
    const facts = (row: HTMLElement) =>
      Object.fromEntries(
        Array.from(row.querySelectorAll("dt")).map((dt) => [
          dt.textContent,
          dt.nextElementSibling?.textContent,
        ]),
      );
    const [first, second] = rows();
    expect(first.textContent).toContain("Muse");
    expect(facts(first)).toEqual({
      作成日: "2026/12/11",
      有効期限: "2027/3/11",
      最終利用: "未使用",
      キーの末尾: "…Ab3d",
    });
    expect(second.textContent).toContain("家の Claude");
    expect(facts(second)).toMatchObject({ 最終利用: "2026/12/12", キーの末尾: "…Zz9_" });
    expect(document.body.textContent).not.toContain("vsr_pat_");
  });

  it("行のボタンは、読み上げでどのキーのものか分かる名前にする(見た目は「無効にする」のまま)", () => {
    renderCard(
      list({
        api_tokens: [token({ id: "a".repeat(26), name: "Muse" }), token({ id: "b".repeat(26), name: "Codex" })],
      }),
    );

    const muse = screen.getByRole("button", { name: "「Muse」を無効にする" });
    const codex = screen.getByRole("button", { name: "「Codex」を無効にする" });

    expect(muse.textContent).toBe("無効にする");
    expect(codex.textContent).toBe("無効にする");
  });

  it("期限切れは印を付け、ボタンは「消す」にする", () => {
    renderCard(list({ api_tokens: [token({ expired: true })] }));

    expect(screen.getByText("期限切れ")).toBeTruthy();
    expect(screen.getByRole("button", { name: "「Muse」を一覧から消す" }).textContent).toBe("消す");
    expect(screen.queryByRole("button", { name: "「Muse」を無効にする" })).toBeNull();
  });

  it("使えるキーが上限なら発行を止め、理由を出す", () => {
    renderCard(
      list({
        limit: 2,
        api_tokens: [token({ id: "a".repeat(26) }), token({ id: "b".repeat(26) })],
      }),
    );

    expect(issueButton()).toHaveProperty("disabled", true);
    expect(screen.getByText(/使えるキーは2本までです/)).toBeTruthy();
  });

  it("期限切れは上限に数えない", () => {
    renderCard(
      list({
        limit: 2,
        api_tokens: [token({ id: "a".repeat(26) }), token({ id: "b".repeat(26), expired: true })],
      }),
    );

    expect(issueButton()).toHaveProperty("disabled", false);
    expect(screen.queryByText(/使えるキーは2本までです/)).toBeNull();
  });

  it("つなぎ方は Muse の手順から見せ、タブで「ほかの AI エージェント」の手順に切り替えられる", () => {
    renderCard(list());
    // 選ばれていない手順は aria-hidden で隠す(getByRole は aria-hidden の中を探さない)
    const shown = (name: string) => screen.queryByRole("group", { name });

    const museTab = screen.getByRole("button", { name: "Muse" });
    const otherTab = screen.getByRole("button", { name: "ほかの AI エージェント" });
    expect(museTab.getAttribute("aria-pressed")).toBe("true");
    expect(otherTab.getAttribute("aria-pressed")).toBe("false");
    expect(shown("Muse に送る文")).toBeTruthy();
    expect(shown("接続先のURL")).toBeNull();

    fireEvent.click(otherTab);
    expect(otherTab.getAttribute("aria-pressed")).toBe("true");
    expect(shown("Muse に送る文")).toBeNull();
    expect(shown("接続先のURL")).toBeTruthy();

    fireEvent.click(museTab);
    expect(shown("Muse に送る文")).toBeTruthy();
    // どちらのタブでも、つながったあとの聞き方は出す
    expect(document.body.textContent).toContain("つながったら、");
  });

  it("つなぎ方の2つの手順は同じ場所に重ねて置き、選んでいないほうは場所を取ったまま隠す", () => {
    renderCard(list());
    // 切り替えてもモーダルの高さが変わらないように、どちらも描いたまま重ねる
    const musePanel = screen.getByLabelText("Muse に送る文").closest("[class*='row-start-1']")!;
    const otherPanel = screen.getByLabelText("接続先のURL").closest("[class*='row-start-1']")!;
    expect(musePanel).toBeTruthy();
    expect(otherPanel).toBeTruthy();
    expect(musePanel.parentElement).toBe(otherPanel.parentElement);
    expect(musePanel.className).toContain("col-start-1");
    expect(otherPanel.className).toContain("col-start-1");

    // 隠すのは visibility だけ(display: none にすると高さが揃わない)。フォーカスも届かないようにする
    expect(musePanel.className).not.toContain("invisible");
    expect(otherPanel.className).toContain("invisible");
    expect(otherPanel.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    expect(otherPanel.getAttribute("aria-hidden")).toBe("true");
    expect(otherPanel.hasAttribute("inert")).toBe(true);
    expect(musePanel.hasAttribute("inert")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "ほかの AI エージェント" }));
    expect(musePanel.className).toContain("invisible");
    expect(musePanel.hasAttribute("inert")).toBe(true);
    expect(otherPanel.className).not.toContain("invisible");
    expect(otherPanel.getAttribute("aria-hidden")).toBeNull();
  });

  it("つなぎ方の「ほかの AI エージェント」に、接続先の URL と認証の指定を出す", () => {
    renderCard(list());
    fireEvent.click(screen.getByRole("button", { name: "ほかの AI エージェント" }));

    expect(screen.getByRole("group", { name: "接続先のURL" }).textContent).toBe(MCP_URL);
    expect(document.body.textContent).toContain("Authorization: Bearer アクセスキー");
    // バトレコが読むのは Authorization ヘッダーだけ。別のヘッダーで送る「API キー」方式は案内しない
    expect(document.body.textContent).toContain("「Bearer トークン」");
    expect(document.body.textContent).not.toContain("API キー");
  });

  it("つなぎ方に、Muse に送る文を出し、そのままコピーできる", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    renderCard(list());

    // 文は改行ごと見せ、接続先の URL を差し込んである
    const prompt = screen.getByRole("group", { name: "Muse に送る文" });
    expect(prompt.textContent).toBe(musePrompt(MCP_URL));
    expect(prompt.textContent).toContain(MCP_URL);
    expect(prompt.className).toContain("whitespace-pre-wrap");
    // キーは文に入れず、返答で求められたときに入れてもらう
    expect(document.body.textContent).toContain("返答で認証情報を求められたら、発行したアクセスキーを入力します。");

    fireEvent.click(screen.getByRole("button", { name: "Muse に送る文をコピーする" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(musePrompt(MCP_URL)));
  });

  it("つなぎ方に、接続を確かめた AI エージェントを書く", () => {
    renderCard(list());

    expect(document.body.textContent).toContain("接続を確かめた AI エージェントは、Muse と VS Code です。");
    // どちらのタブを選んでいても出す(タブの外に置く)
    fireEvent.click(screen.getByRole("button", { name: "ほかの AI エージェント" }));
    expect(screen.getByText(/接続を確かめた AI エージェントは/)).toBeTruthy();
  });

  it("つなぎ方に、あとから増えた機能が使えないときはコネクタを作り直すよう案内する", () => {
    renderCard(list());

    // AI エージェントは、コネクタを作ったときの機能の一覧を使い続ける
    const hint = screen.getByText(/あとから増えた機能が AI から使えないときは/);
    expect(hint.textContent).toContain("コネクタ（接続の設定）を作り直してください");
    // 作り直すにはキーをもう一度入れる。キーは発行のときにしか見せていないので、無ければ発行し直す
    expect(hint.textContent).toContain("アクセスキーをもう一度入力します");
    expect(hint.textContent).toContain("新しいキーを発行してください");
    // どちらのタブを選んでいても出す(タブの外に置く)
    fireEvent.click(screen.getByRole("button", { name: "ほかの AI エージェント" }));
    expect(screen.getByText(/あとから増えた機能が AI から使えないときは/)).toBeTruthy();
  });
});

describe("ApiTokenCard: 発行", () => {
  const openForm = async () => {
    fireEvent.click(issueButton()!);
    return (await screen.findByLabelText(/名前/)) as HTMLInputElement;
  };
  const submit = () => fireEvent.click(screen.getByRole("button", { name: "発行" }));
  // 発行して、キーの表示まで進める
  const issue = async () => {
    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();
    await screen.findByText("アクセスキーを発行しました");
  };
  // コピーのボタンを押さずに閉じる(1回目は確かめられるので、もう一度押す)
  const closeKeyWithoutCopying = () => {
    fireEvent.click(screen.getByRole("button", { name: "キーを控えたので閉じる" }));
    fireEvent.click(screen.getByRole("button", { name: "それでも閉じる" }));
  };
  const stubClipboard = () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    return writeText;
  };
  // nginx が自分で返す HTML の応答(webapp の入れ替え中の 503、流量制限の 429)
  const html = (status: number) =>
    new Response("<html><body>nginx</body></html>", { status, headers: { "content-type": "text/html" } });

  it("名前を入れるまで発行できず、キーで読める範囲を先に伝える", async () => {
    renderCard(list());

    const input = await openForm();

    // 「だれが」を書かずにキーの側から伝える(持っていればだれでも使えるので、人に見せないことも添える)
    expect(screen.getByText(/このキーを使うと、/)).toBeTruthy();
    expect(screen.getByText(/対戦記録・デッキ・メモ・成績をすべて読めます/)).toBeTruthy();
    // 規約に並べたものと同じ範囲を伝える(ユーザ名・ユーザID・称号・Myジム・連携の有無)
    expect(
      screen.getByText(
        /ユーザ名・ユーザID・称号とランク（判定に使うシティリーグの成績を含む）・Myジムの店舗・プレイヤーズクラブと連携しているかも読めます/,
      ),
    ).toBeTruthy();
    expect(screen.getByText(/書き込みや削除はできません/)).toBeTruthy();
    expect(screen.getByText(/信頼できる\s*AI エージェントにだけ渡し、ほかの人には見せないでください/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "発行" })).toHaveProperty("disabled", true);

    fireEvent.change(input, { target: { value: "Muse" } });
    expect(screen.getByRole("button", { name: "発行" })).toHaveProperty("disabled", false);
  });

  it("発行した直後の画面のつなぎ方には、コネクタの作り直しの案内を出さない", async () => {
    renderCard(list(), issuing);
    await issue();

    // これからつなぐ人には要らない案内で、キーの下が長くなるだけなので、カードの「つなぎ方」にだけ出す
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("group", { name: "Muse に送る文" })).toBeTruthy();
    expect(within(dialog).queryByText(/作り直してください/)).toBeNull();
  });

  it("既定の期限は 90日 で、選び直した期限で発行する", async () => {
    const { calls } = renderCard(list(), issuing);

    const input = await openForm();
    expect(screen.getByRole("radio", { name: "90日" }).getAttribute("aria-checked")).toBe("true");

    fireEvent.change(input, { target: { value: "  Muse  " } });
    fireEvent.click(screen.getByRole("radio", { name: "1年" }));
    submit();

    await screen.findByText("アクセスキーを発行しました");
    expect(calls).toEqual([
      { method: "POST", path: "/api/api_tokens", body: { name: "Muse", expires_in_days: 365 } },
    ]);
    expect(sendGAEvent).toHaveBeenCalledWith("event", "api_token_create", { expires_in_days: 365 });
  });

  it("名前の欄で Enter を押すと発行する", async () => {
    const { calls } = renderCard(list(), issuing);

    const input = await openForm();
    fireEvent.change(input, { target: { value: "Muse" } });
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });

    await screen.findByText("アクセスキーを発行しました");
    expect(calls).toEqual([
      { method: "POST", path: "/api/api_tokens", body: { name: "Muse", expires_in_days: 90 } },
    ]);
  });

  it("名前の欄の Enter でも、発行できない状態では送らない", async () => {
    let release: (response: Response) => void = () => {};
    const { calls } = renderCard(list(), (method) =>
      method === "POST"
        ? new Promise<Response>((resolve) => {
            release = resolve;
          })
        : undefined,
    );

    const input = await openForm();

    // 名前が空
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    // かな漢字変換を確定する Enter(isComposing。Safari は keyCode 229 だけが付く)
    fireEvent.change(input, { target: { value: "みゅーず" } });
    fireEvent.keyDown(input, { key: "Enter", code: "Enter", isComposing: true });
    fireEvent.keyDown(input, { key: "Enter", code: "Enter", keyCode: 229 });
    // 押しっぱなしの繰り返し
    fireEvent.keyDown(input, { key: "Enter", code: "Enter", repeat: true });
    // Enter 以外のキー
    fireEvent.keyDown(input, { key: "a", code: "KeyA" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(calls).toEqual([]);

    // 送ったあとの Enter(応答待ち)は、二重に送らない
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    await waitFor(() => expect(calls).toHaveLength(1));
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(calls).toHaveLength(1);

    release(json({ ...token(), token: PLAINTEXT }, 201));
    await screen.findByText("アクセスキーを発行しました");
  });

  it("発行直後にだけキーを出し、閉じたあとは一覧にも入力の画面にも残さない", async () => {
    renderCard(list(), issuing);

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();

    await screen.findByText("アクセスキーを発行しました");
    expect(screen.getByLabelText("アクセスキー").textContent).toBe(PLAINTEXT);
    expect(screen.getByText(/表示されるのは今だけです/)).toBeTruthy();

    // 一覧には足すが、キーそのものは持たせない
    expect(rowTexts()).toHaveLength(1);
    expect(rowTexts()[0]).not.toContain("vsr_pat_");

    closeKeyWithoutCopying();
    await waitFor(() => expect(document.body.textContent).not.toContain(PLAINTEXT));

    // 開き直しても、前のキーは出ない
    await openForm();
    expect(document.body.textContent).not.toContain(PLAINTEXT);
    expect(screen.queryByText("アクセスキーを発行しました")).toBeNull();
  });

  it("発行したら一覧をすぐ取り直すが、router.refresh() はキーの表示を閉じるまで呼ばない", async () => {
    const { gets } = renderCard(list(), issuing);
    await waitFor(() => expect(gets.count).toBe(1)); // マウント直後の取り直し

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();
    await screen.findByText("アクセスキーを発行しました");

    await waitFor(() => expect(gets.count).toBe(2));
    expect(screen.getByLabelText("アクセスキー").textContent).toBe(PLAINTEXT);
    expect(rowTexts()).toHaveLength(1);
    // 表示中に呼ぶと、ページごと読み込み直されてキーが消えることがある(ビルドの食い違い・
    // 通信の失敗)。「戻るでモーダルを閉じる」ための履歴の目印も消える
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(routerRefresh).not.toHaveBeenCalled();

    closeKeyWithoutCopying();

    await waitFor(() => expect(routerRefresh).toHaveBeenCalledTimes(1));
  });

  it("キーの表示は、ESC でも閉じない", async () => {
    renderCard(list(), issuing);

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();
    await screen.findByText("アクセスキーを発行しました");

    // ブラウザの「戻る」も、この ESC と同じ経路で閉じようとする(hooks/useCloseModalOnBack)
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.getByLabelText("アクセスキー").textContent).toBe(PLAINTEXT);
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("応答を待っている間は、二重に送らず、閉じることもできない", async () => {
    let release: (response: Response) => void = () => {};
    const { calls, signals } = renderCard(list(), (method) =>
      method === "POST"
        ? new Promise<Response>((resolve) => {
            release = resolve;
          })
        : undefined,
    );

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();
    await waitFor(() => expect(calls).toHaveLength(1));

    // 待つ上限を付けている(付いていないと、回線が詰まったときに抜けられない)
    expect(signals[0]).toBeInstanceOf(AbortSignal);

    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /発行/ }));
    fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(calls).toHaveLength(1);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "キャンセル" })).toHaveProperty("disabled", true);

    release(json({ ...token(), token: PLAINTEXT }, 201));
    await screen.findByText("アクセスキーを発行しました");
  });

  it("時間切れなら待つよう伝え、届いていたかもしれない発行を一覧の取り直しで拾う", async () => {
    const { gets, state } = renderCard(list(), (method, _path, _body, server) => {
      if (method !== "POST") return undefined;
      // 発行は届いていたが、応答が返る前に時間切れになった
      server.server = { ...server.server, api_tokens: [token()] };
      throw timeoutError();
    });
    await waitFor(() => expect(gets.count).toBe(1));

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();

    await waitFor(() => expect(toasts()).toHaveLength(1));
    expect(String(toasts()[0].description)).toMatch(/応答がありませんでした/);
    await waitFor(() => expect(rowTexts()).toHaveLength(1));
    expect(state.server.api_tokens).toHaveLength(1);
  });

  it("キーをコピーできる", async () => {
    const writeText = stubClipboard();
    renderCard(list(), issuing);

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();
    await screen.findByText("アクセスキーを発行しました");

    fireEvent.click(screen.getByRole("button", { name: "アクセスキーをコピーする" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(PLAINTEXT));
    expect(toasts().some((toast) => toast.title === "アクセスキーをコピーしました")).toBe(true);
  });

  it.each([
    [409, /5本までです/],
    [429, /1時間ほど待って/],
    [503, /一時的に停止/],
  ])("%i で断られたら理由を伝え、入力の画面のままにする", async (status, expected) => {
    renderCard(list(), (method) =>
      method === "POST" ? json({ message: "upstream says no" }, status) : undefined,
    );

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();

    await waitFor(() => expect(toasts()).toHaveLength(1));
    expect(toasts()[0].title).toBe("発行できませんでした");
    expect(String(toasts()[0].description)).toMatch(expected);
    expect(screen.queryByText("アクセスキーを発行しました")).toBeNull();
    expect(screen.getByRole("button", { name: "発行" })).toBeTruthy();
    expect(sendGAEvent).not.toHaveBeenCalled();
    expect(routerRefresh).not.toHaveBeenCalled();
  });

  it.each([
    [409, /5本までです/],
    [429, /1時間ほど待って/],
  ])(
    "%i のあとは「発行」を押せなくし、理由を画面にも出す(押すたびに発行の回数の枠が減るため)",
    async (status, expected) => {
      const { calls } = renderCard(list(), (method) =>
        method === "POST" ? json({ message: "upstream says no" }, status) : undefined,
      );

      fireEvent.change(await openForm(), { target: { value: "Muse" } });
      submit();
      await waitFor(() => expect(toasts()).toHaveLength(1));

      const dialog = screen.getByRole("dialog");
      await waitFor(() =>
        expect(within(dialog).getByRole("button", { name: "発行" })).toHaveProperty("disabled", true),
      );
      expect(within(dialog).getByText(expected)).toBeTruthy();

      // 名前を変えても押せないまま。押しても送らない
      fireEvent.change(screen.getByLabelText(/名前/), { target: { value: "Muse2" } });
      submit();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(calls).toHaveLength(1);

      // 開き直せば、また試せる
      fireEvent.click(within(dialog).getByRole("button", { name: "キャンセル" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      fireEvent.change(await openForm(), { target: { value: "Muse" } });
      expect(screen.getByRole("button", { name: "発行" })).toHaveProperty("disabled", false);
    },
  );

  it("発行の停止(503)のあとは、「発行」を押せるままにする(止まっているだけで、回数の枠は減らない)", async () => {
    renderCard(list(), (method) =>
      method === "POST" ? json({ message: "mcp is disabled" }, 503) : undefined,
    );

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();
    await waitFor(() => expect(toasts()).toHaveLength(1));

    expect(screen.getByRole("button", { name: "発行" })).toHaveProperty("disabled", false);
  });

  it.each([
    [503, /サーバーに繋がりませんでした/, /一時的に停止/],
    [429, /アクセスが集中しています/, /1時間ほど待って/],
  ])(
    "nginx が HTML で返す %i は、発行の停止・回数の上限として伝えず、「発行」も止めない",
    async (status, expected, wrong) => {
      renderCard(list(), (method) => (method === "POST" ? html(status) : undefined));

      fireEvent.change(await openForm(), { target: { value: "Muse" } });
      submit();
      await waitFor(() => expect(toasts()).toHaveLength(1));

      expect(String(toasts()[0].description)).toMatch(expected);
      expect(String(toasts()[0].description)).not.toMatch(wrong);
      expect(screen.getByRole("button", { name: "発行" })).toHaveProperty("disabled", false);
      expect(within(screen.getByRole("dialog")).queryByText(wrong)).toBeNull();
    },
  );

  it("断られたら一覧を取り直す(ほかのタブで発行していて上限だった場合に追いつく)", async () => {
    // 画面は0本のつもりだが、サーバには上限の2本がある
    const full = list({
      limit: 2,
      api_tokens: [token({ id: "a".repeat(26), name: "別タブ1" }), token({ id: "b".repeat(26), name: "別タブ2" })],
    });
    let listed = list({ limit: 2 });
    const { gets } = renderCard(list({ limit: 2 }), (method) => {
      if (method === "GET") return json(listed);
      return json({ message: "too many api tokens" }, 409);
    });
    await waitFor(() => expect(gets.count).toBe(1));

    listed = full;
    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();

    await waitFor(() => expect(rowTexts()).toHaveLength(2));
    expect(String(toasts()[0].description)).toMatch(/2本までです/);
    expect(screen.getByRole("button", { name: "発行" })).toHaveProperty("disabled", true);
  });

  it("開いている間に、ほかのタブの発行で上限に達したら、送る前に「発行」を止める", async () => {
    const full = list({
      limit: 2,
      api_tokens: [token({ id: "a".repeat(26), name: "別タブ1" }), token({ id: "b".repeat(26), name: "別タブ2" })],
    });
    const { calls, rerender } = renderCard(list({ limit: 2 }));

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    expect(screen.getByRole("button", { name: "発行" })).toHaveProperty("disabled", false);

    // ほかの部品の router.refresh() で、サーバが取った一覧が差し替わる
    vi.mocked(fetch).mockImplementation(async () => json(full));
    rerender(<ApiTokenCard initial={full} mcpUrl={MCP_URL} />);

    const dialog = screen.getByRole("dialog");
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "発行" })).toHaveProperty("disabled", true),
    );
    expect(within(dialog).getByText(/2本までです/)).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it("コピーのボタンを押す前に閉じようとしたら、1回目は確かめるだけで閉じない", async () => {
    renderCard(list(), issuing);
    await issue();

    fireEvent.click(screen.getByRole("button", { name: "キーを控えたので閉じる" }));

    // まだ閉じていない。キーも出たまま
    expect(screen.getByRole("alert").textContent).toMatch(/コピーのボタンがまだ押されていません/);
    expect(screen.getByLabelText("アクセスキー").textContent).toBe(PLAINTEXT);
    expect(screen.queryByRole("button", { name: "キーを控えたので閉じる" })).toBeNull();

    // 長押しで写した人もいるので、もう一度押せば閉じる
    fireEvent.click(screen.getByRole("button", { name: "それでも閉じる" }));
    await waitFor(() => expect(document.body.textContent).not.toContain(PLAINTEXT));
  });

  it("コピーのボタンを押したあとは、1回で閉じる。確かめている最中に押しても、確かめるのをやめる", async () => {
    stubClipboard();
    renderCard(list(), issuing);
    await issue();

    fireEvent.click(screen.getByRole("button", { name: "キーを控えたので閉じる" }));
    expect(screen.getByRole("button", { name: "それでも閉じる" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "アクセスキーをコピーする" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "キーを控えたので閉じる" }));
    await waitFor(() => expect(document.body.textContent).not.toContain(PLAINTEXT));
  });

  it("開き直したら、前回コピーしたことは引き継がない", async () => {
    stubClipboard();
    renderCard(list(), issuing);
    await issue();
    fireEvent.click(screen.getByRole("button", { name: "アクセスキーをコピーする" }));
    await waitFor(() => expect(toasts().some((t) => t.title === "アクセスキーをコピーしました")).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: "キーを控えたので閉じる" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await issue();
    fireEvent.click(screen.getByRole("button", { name: "キーを控えたので閉じる" }));

    expect(screen.getByRole("button", { name: "それでも閉じる" })).toBeTruthy();
  });

  it("キーの表示中は、読み込み直し・ページの移動の前にブラウザの確認を出させ、覆いにも読み込み直しを見送らせる", async () => {
    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    renderCard(list(), issuing);

    // 入力の段では、何も止めない
    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    expect(leave()).toBe(false);
    expect(isPageReloadHeld()).toBe(false);

    submit();
    await screen.findByText("アクセスキーを発行しました");
    // 確認の仕掛けは、表示のあとの effect で入る。表示が出た直後だと、負荷の高いときに
    // まだ入っていないことがある(全体を並列で流したときに1回落ちた)ので、入るのを待つ
    await waitFor(() => expect(leave()).toBe(true));
    expect(isPageReloadHeld()).toBe(true);

    closeKeyWithoutCopying();
    await waitFor(() => expect(isPageReloadHeld()).toBe(false));
    expect(leave()).toBe(false);
  });

  describe("キーの表示中に push 通知がタップされたとき", () => {
    // jsdom は navigator.serviceWorker を持たないので、知らせを受け取れるだけの代わりを置く
    const listeners = new Set<(event: MessageEvent) => void>();
    const deliver = (data: unknown) =>
      act(() => listeners.forEach((listener) => listener(new MessageEvent("message", { data }))));

    beforeEach(() => {
      listeners.clear();
      Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: {
          ready: new Promise(() => {}),
          addEventListener: (_type: string, listener: (event: MessageEvent) => void) =>
            listeners.add(listener),
          removeEventListener: (_type: string, listener: (event: MessageEvent) => void) =>
            listeners.delete(listener),
        },
      });
    });

    afterEach(() => {
      Reflect.deleteProperty(navigator, "serviceWorker");
    });

    it("Service Worker が開かずに見送ったら、あとでベルから開けると知らせる", async () => {
      renderCard(list(), issuing);
      await issue();
      await waitFor(() => expect(listeners.size).toBe(1));
      addToast.mockClear();

      deliver({ type: "something-else" });
      expect(toasts()).toEqual([]);

      deliver({ type: "vsrec:push-deferred" });
      expect(toasts().map((t) => t.title)).toEqual(["通知はあとで開けます"]);
      expect(String(toasts()[0].description)).toContain("ベル");
      // キーは表示されたまま
      expect(screen.getByLabelText("アクセスキー").textContent).toBe(PLAINTEXT);
    });

    it("キーを表示していない間(入力の段・閉じたあと)は、知らせを聞かない", async () => {
      renderCard(list(), issuing);
      fireEvent.change(await openForm(), { target: { value: "Muse" } });
      expect(listeners.size).toBe(0);

      submit();
      await screen.findByText("アクセスキーを発行しました");
      await waitFor(() => expect(listeners.size).toBe(1));

      closeKeyWithoutCopying();
      await waitFor(() => expect(listeners.size).toBe(0));
    });
  });

  it("キーの表示中に一覧が「無効・キーなし」へ差し替わっても、モーダルごと消えない", async () => {
    const { rerender } = renderCard(list(), issuing);
    await issue();

    const off = list({ enabled: false });
    vi.mocked(fetch).mockImplementation(async () => json(off));
    rerender(<ApiTokenCard initial={off} mcpUrl={MCP_URL} />);
    // 取り直しの結果(無効・0 本)が入るのを待つ
    await waitFor(() => expect(screen.queryByRole("button", { name: "アクセスキーを発行する", hidden: true })).toBeNull());

    expect(screen.getByLabelText("アクセスキー").textContent).toBe(PLAINTEXT);

    closeKeyWithoutCopying();
    // 閉じたら、決まりどおり欄ごと消える
    await waitFor(() => expect(document.body.textContent).not.toContain("AI エージェント連携"));
  });

  it("発行できたら、フォーカスをコピーのボタンへ移す(押した「発行」のボタンは消えるため)", async () => {
    renderCard(list(), issuing);
    await issue();

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "アクセスキーをコピーする" })),
    );
  });

  it("計測の送信が例外を出しても、発行できたキーは表示する", async () => {
    sendGAEvent.mockImplementationOnce(() => {
      throw new Error("gtag is not ready");
    });
    renderCard(list(), issuing);

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();

    await screen.findByText("アクセスキーを発行しました");
    expect(screen.getByLabelText("アクセスキー").textContent).toBe(PLAINTEXT);
    expect(rowTexts()).toHaveLength(1);
  });

  it("AbortSignal.timeout が無いブラウザ(Safari 15 以前)でも発行でき、待つ上限も付く", async () => {
    const nativeTimeout = AbortSignal.timeout;
    Object.defineProperty(AbortSignal, "timeout", { configurable: true, writable: true, value: undefined });
    try {
      const { signals } = renderCard(list(), issuing);
      await issue();

      expect(signals[0]).toBeInstanceOf(AbortSignal);
      expect(toasts()).toHaveLength(0);
    } finally {
      Object.defineProperty(AbortSignal, "timeout", { configurable: true, writable: true, value: nativeTimeout });
    }
  });

  it("キーの無い応答は成功として扱わない", async () => {
    renderCard(list(), (method) => (method === "POST" ? json(token(), 201) : undefined));

    fireEvent.change(await openForm(), { target: { value: "Muse" } });
    submit();

    await waitFor(() => expect(toasts()).toHaveLength(1));
    expect(toasts()[0].title).toBe("発行できませんでした");
    expect(screen.queryByText("アクセスキーを発行しました")).toBeNull();
  });
});

describe("ApiTokenCard: 無効化", () => {
  it("確認してから無効にし、一覧から外す", async () => {
    const { calls, gets } = renderCard(list({ api_tokens: [token()] }), revoking);
    await waitFor(() => expect(gets.count).toBe(1));

    fireEvent.click(screen.getByRole("button", { name: "「Muse」を無効にする" }));

    // 押しただけでは消さない
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("「Muse」")).toBeTruthy();
    expect(within(dialog).getByText(/すぐにバトレコのデータを読めなくなります/)).toBeTruthy();
    expect(calls).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole("button", { name: "無効にする" }));

    await waitFor(() => expect(rowTexts()).toHaveLength(0));
    expect(calls).toEqual([
      { method: "DELETE", path: "/api/api_tokens/01KZNTTDTF88D814T7GQHGYNTX", body: undefined },
    ]);
    expect(toasts().some((toast) => toast.title === "アクセスキーを無効にしました")).toBe(true);
    // 一覧を取り直し、確認のモーダルが閉じてからルータキャッシュの描画結果も新しくする
    await waitFor(() => expect(gets.count).toBe(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(routerRefresh).toHaveBeenCalledTimes(1));
  });

  it("応答を待っている間は閉じられず、待つ上限を付けている", async () => {
    let release: (response: Response) => void = () => {};
    const { calls, signals } = renderCard(list({ api_tokens: [token()] }), (method) =>
      method === "DELETE"
        ? new Promise<Response>((resolve) => {
            release = resolve;
          })
        : undefined,
    );

    fireEvent.click(screen.getByRole("button", { name: "「Muse」を無効にする" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "無効にする" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(signals[0]).toBeInstanceOf(AbortSignal);

    fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "キャンセル" })).toHaveProperty("disabled", true);
    expect(routerRefresh).not.toHaveBeenCalled();

    release(new Response(null, { status: 204 }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("キャンセルしたら何もしない", async () => {
    const { calls } = renderCard(list({ api_tokens: [token()] }), revoking);

    fireEvent.click(screen.getByRole("button", { name: "「Muse」を無効にする" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "キャンセル" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls).toHaveLength(0);
    expect(screen.getByText("Muse", TOKEN_NAME)).toBeTruthy();
    expect(routerRefresh).not.toHaveBeenCalled();
  });

  it("失敗したら一覧に残し、失敗を伝える", async () => {
    renderCard(list({ api_tokens: [token()] }), (method) =>
      method === "DELETE" ? json({ message: "internal server error" }, 500) : undefined,
    );

    fireEvent.click(screen.getByRole("button", { name: "「Muse」を無効にする" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "無効にする" }));

    await waitFor(() => expect(toasts()).toHaveLength(1));
    expect(toasts()[0].title).toBe("無効にできませんでした");
    expect(rowTexts()).toHaveLength(1);
    expect(routerRefresh).not.toHaveBeenCalled();
  });

  it("失敗したら一覧を取り直す(時間切れでも、実は届いていた無効化を拾う)", async () => {
    const { gets } = renderCard(list({ api_tokens: [token()] }), (method, _path, _body, server) => {
      if (method !== "DELETE") return undefined;
      server.server = { ...server.server, api_tokens: [] };
      throw timeoutError();
    });
    await waitFor(() => expect(gets.count).toBe(1));

    fireEvent.click(screen.getByRole("button", { name: "「Muse」を無効にする" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "無効にする" }));

    await waitFor(() => expect(toasts()).toHaveLength(1));
    await waitFor(() => expect(rowTexts()).toHaveLength(0));
  });
});

describe("ApiTokenCard: 接続先の URL をブラウザで開いて送られてきた人", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/users?from=mcp&utm_source=x");
  });
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("説明を出し、つなぎ方を開き、欄までスクロールして、URL から印だけを消す", async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scrollIntoView });
    renderCard(list(), undefined, true);

    const notice = await screen.findByRole("status");
    expect(notice.textContent).toContain("AI エージェントの設定に登録するための接続先で、ブラウザでは使えません");
    expect(document.querySelector("details")?.open).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    // ほかのクエリは残す
    expect(window.location.search).toBe("?utm_source=x");
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it("機能が無効の間は説明を出さないが、印は消す", async () => {
    renderCard(list({ enabled: false, api_tokens: [token()] }), undefined, true);

    await waitFor(() => expect(window.location.search).toBe("?utm_source=x"));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("印が無ければ説明を出さず、つなぎ方も閉じたまま", () => {
    window.history.replaceState(null, "", "/users");
    renderCard(list(), undefined, false);

    expect(screen.queryByRole("status")).toBeNull();
    expect(document.querySelector("details")?.open).toBe(false);
  });
});
