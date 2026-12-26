// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import CreateMatchModal from "@app/components/organisms/Match/Modal/CreateMatchModal";

import { MatchGetResponseType } from "@app/types/match";
import { RecordGetByIdResponseType } from "@app/types/record";
import { MATCH_DRAFTS_KEY, readMatchDraft } from "@app/utils/matchDraft";

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }),
}));
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));

// 完了・失敗の通知(addToast)だけを差し替える。他の HeroUI の部品は本物を使う
const addToast = vi.hoisted(() => vi.fn(() => "toast-1"));
vi.mock("@heroui/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@heroui/react")>()),
  addToast,
  closeToast: vi.fn(),
}));

// 環境リターンの準備(使用デッキ対相手の勝率の取得)だけを差し替える
const fetchOpponentMatchup = vi.hoisted(() => vi.fn());
vi.mock("@app/utils/deckMatchup", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/deckMatchup")>()),
  fetchOpponentMatchup,
}));

// jsdom は ResizeObserver / IntersectionObserver を持たない
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
} as unknown as typeof IntersectionObserver;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  addToast.mockClear();
  fetchOpponentMatchup.mockReset();
  // 書きかけの入力(下書き)を次のテストへ持ち越さない
  window.localStorage.clear();
});

const json = { "content-type": "application/json" };

const RECORD_ID = "01KZNTTDTF88D814T7GQHGYNR1";
const MATCHES = "/api/matches";

// 集計対象の記録(環境リターンの対象になる)
const record = {
  id: RECORD_ID,
  created_at: new Date().toISOString(),
  official_event_id: 0,
  tonamel_event_id: "",
  friend_id: "",
  unofficial_event_id: "",
  user_id: "u1",
  deck_id: "deck-1",
  deck_code_id: "",
  event_date: new Date().toISOString(),
  private_flg: true,
  ignore_stats_flg: false,
  regulation_id: 1,
  tcg_meister_url: "",
  memo: "",
  tags: [],
} as unknown as RecordGetByIdResponseType;

const createdMatch = { id: "01KZNTTDTF88D814T7GQHGYNM1", record_id: RECORD_ID, games: [] };

/** 対戦の登録(POST /api/matches)への応答を決め、何回送られたかを数える */
function stubFetch(respondToCreate: () => Response) {
  let posts = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url) === MATCHES && init?.method === "POST") {
        posts += 1;
        return respondToCreate();
      }
      return new Response("[]", { headers: json });
    }),
  );

  return { posts: () => posts };
}

const modalElement = (props: {
  onClose: () => void;
  setMatches: () => void;
  matches?: MatchGetResponseType[] | null;
  isOpen?: boolean;
}) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
    <CreateMatchModal
      record={record}
      matches={props.matches ?? null}
      setMatches={props.setMatches}
      isOpen={props.isOpen ?? true}
      onOpenChange={props.onClose}
      onClose={props.onClose}
    />
  </SWRConfig>
);

const renderModal = (props: Parameters<typeof modalElement>[0]) => render(modalElement(props));

// 予選/本戦だけを持つ対戦(開いたときの初期値の判定に使う項目だけ)
const stagedMatch = (
  id: string,
  createdAt: string,
  stage: { q?: boolean; f?: boolean },
): MatchGetResponseType =>
  ({
    id,
    record_id: RECORD_ID,
    created_at: createdAt as unknown as Date,
    qualifying_round_flg: stage.q ?? false,
    final_tournament_flg: stage.f ?? false,
    games: [],
    pokemon_sprites: [],
    tags: [],
  }) as unknown as MatchGetResponseType;

const stageBox = (name: "🎯 予選" | "🏆 本戦") =>
  screen.getByRole("checkbox", { name }) as HTMLInputElement;

const submitButton = () => screen.getByRole("button", { name: "作成" });
const isDisabled = (el: HTMLElement) =>
  el.hasAttribute("disabled") || el.getAttribute("data-disabled") === "true";

// いちばん少ない入力で作成できる形(不戦勝)にして、作成を押す
const submitDefaultVictory = async () => {
  fireEvent.click(await screen.findByRole("switch", { name: "不戦勝" }));
  await waitFor(() => expect(isDisabled(submitButton())).toBe(false));
  fireEvent.click(submitButton());
};

const toasts = () => addToast.mock.calls.map((c) => (c as unknown[])[0] as { title: string; description?: unknown });
const toastTitles = () => toasts().map((t) => t.title);

describe("CreateMatchModal", () => {
  /*
   * 保存が済んだあとの後処理が、登録と同じ try に入っていた。そこで例外が出ると「追加に失敗」と出て、
   * フォームは入力を残したまま開いている。もう一度押すと、同じ対戦が二重に入る。
   */
  it("保存のあと環境リターンの準備で例外が出ても、失敗とは出さず完了として閉じる", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchOpponentMatchup.mockRejectedValue(new TypeError("stat.decks is not iterable"));
    const { posts } = stubFetch(
      () => new Response(JSON.stringify(createdMatch), { status: 201, headers: json }),
    );
    const onClose = vi.fn();
    const setMatches = vi.fn();
    renderModal({ onClose, setMatches });

    await submitDefaultVictory();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(fetchOpponentMatchup).toHaveBeenCalledTimes(1);
    expect(posts()).toBe(1);
    expect(setMatches).toHaveBeenCalledTimes(1);
    expect(toastTitles()).toContain("対戦結果の追加が完了");
    expect(toastTitles()).not.toContain("対戦結果の追加に失敗");
  });

  it("保存のあと応答を読めなくても、失敗とは出さず、一覧の取り直しを促して閉じる", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { posts } = stubFetch(() => new Response("<html>", { status: 201 }));
    const onClose = vi.fn();
    const setMatches = vi.fn();
    renderModal({ onClose, setMatches });

    await submitDefaultVictory();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(posts()).toBe(1);
    // 応答を読めていないので、一覧には足せていない
    expect(setMatches).not.toHaveBeenCalled();
    expect(toastTitles()).not.toContain("対戦結果の追加に失敗");
    const done = toasts().find((t) => t.title === "対戦結果の追加が完了");
    expect(String(done?.description)).toContain("読み込み直してください");
  });

  it("保存そのものに失敗したら閉じず、失敗の理由を崩さずに出し、そのままやり直せる", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let failing = true;
    const { posts } = stubFetch(() =>
      failing
        ? // BFF 自身の失敗(ログイン切れ)。本文は { error } で、message を持たない
          new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: json })
        : new Response(JSON.stringify(createdMatch), { status: 201, headers: json }),
    );
    fetchOpponentMatchup.mockResolvedValue(null);
    const onClose = vi.fn();
    const setMatches = vi.fn();
    const { container } = renderModal({ onClose, setMatches });

    await submitDefaultVictory();

    await waitFor(() => expect(toastTitles()).toContain("対戦結果の追加に失敗"));
    await waitFor(() => expect(isDisabled(submitButton())).toBe(false));
    expect(onClose).not.toHaveBeenCalled();
    expect(setMatches).not.toHaveBeenCalled();

    // トーストの本文(JSX)を描いて、利用者に見える文言を確かめる
    const failed = toasts().find((t) => t.title === "対戦結果の追加に失敗");
    const { container: toastBody } = render(<>{failed?.description as React.ReactNode}</>, {
      container: container.ownerDocument.body.appendChild(document.createElement("div")),
    });
    expect(toastBody.textContent).toContain("ログインし直してください");
    expect(toastBody.textContent).toContain("HTTP error: 401 Message: unauthorized");
    expect(toastBody.textContent).not.toContain("undefined");

    failing = false;
    fireEvent.click(submitButton());

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(posts()).toBe(2);
    expect(setMatches).toHaveBeenCalledTimes(1);
  });

  it("記録の対戦結果が上限に達していたら(409)、英語の文言ではなく、どうすればよいかを出す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { posts } = stubFetch(
      () => new Response(JSON.stringify({ message: "too many matches" }), { status: 409, headers: json }),
    );
    const onClose = vi.fn();
    const setMatches = vi.fn();
    const { container } = renderModal({ onClose, setMatches });

    await submitDefaultVictory();

    await waitFor(() => expect(toastTitles()).toContain("対戦結果の追加に失敗"));
    expect(posts()).toBe(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(setMatches).not.toHaveBeenCalled();

    const failed = toasts().find((t) => t.title === "対戦結果の追加に失敗");
    const { container: toastBody } = render(<>{failed?.description as React.ReactNode}</>, {
      container: container.ownerDocument.body.appendChild(document.createElement("div")),
    });
    expect(toastBody.textContent).toContain("上限に達しています");
    expect(toastBody.textContent).toContain("新しい記録を作って");
    expect(toastBody.textContent).not.toContain("too many matches");
  });

  it("使用デッキ対相手の勝率が取れたら、完了トーストの代わりにシートを重ね、フォームは閉じない", async () => {
    fetchOpponentMatchup.mockResolvedValue({
      count: 3,
      wins: 2,
      losses: 1,
      draws: 0,
      winRate: 2 / 3,
      winStreak: 1,
      environmentTitle: "現環境",
    });
    stubFetch(() => new Response(JSON.stringify(createdMatch), { status: 201, headers: json }));
    const onClose = vi.fn();
    const setMatches = vi.fn();
    renderModal({ onClose, setMatches });

    await submitDefaultVictory();

    await screen.findByText("使用デッキとこの相手の相性");
    expect(document.body.textContent).toContain("2勝1敗");
    // 記録の使用デッキ・環境の判定に要る値を渡している
    expect(fetchOpponentMatchup).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", deckId: "deck-1", regulationId: 1 }),
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(toastTitles()).not.toContain("対戦結果の追加が完了");
  });

  it("記録が集計対象外なら、勝率を取りに行かず完了トーストで閉じる", async () => {
    stubFetch(() => new Response(JSON.stringify(createdMatch), { status: 201, headers: json }));
    const onClose = vi.fn();
    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <CreateMatchModal
          record={{ ...record, ignore_stats_flg: true }}
          matches={null}
          setMatches={vi.fn()}
          isOpen
          onOpenChange={onClose}
          onClose={onClose}
        />
      </SWRConfig>,
    );

    await submitDefaultVictory();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(fetchOpponentMatchup).not.toHaveBeenCalled();
    expect(toastTitles()).toContain("対戦結果の追加が完了");
  });

  it("この対戦を集計から外して作成すると、その指定を送り、勝率を取りに行かない", async () => {
    let body: { ignore_stats_flg?: boolean } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url) === MATCHES && init?.method === "POST") {
          body = JSON.parse(String(init.body));
          return new Response(JSON.stringify(createdMatch), { status: 201, headers: json });
        }
        return new Response("[]", { headers: json });
      }),
    );
    const onClose = vi.fn();
    renderModal({ onClose, setMatches: vi.fn() });

    fireEvent.click(
      await screen.findByRole("switch", { name: "この対戦を戦績集計から除外する" }),
    );
    await submitDefaultVictory();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(body.ignore_stats_flg).toBe(true);
    // 今の1戦が集計に入らないので、環境リターン(使用デッキ対相手の勝率)は出さない
    expect(fetchOpponentMatchup).not.toHaveBeenCalled();
    expect(toastTitles()).toContain("対戦結果の追加が完了");
  });

  it("切り替えなければ、集計に含める指定で送る", async () => {
    let body: { ignore_stats_flg?: boolean } = {};
    fetchOpponentMatchup.mockResolvedValue(null);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url) === MATCHES && init?.method === "POST") {
          body = JSON.parse(String(init.body));
          return new Response(JSON.stringify(createdMatch), { status: 201, headers: json });
        }
        return new Response("[]", { headers: json });
      }),
    );
    const onClose = vi.fn();
    renderModal({ onClose, setMatches: vi.fn() });

    await submitDefaultVictory();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(body.ignore_stats_flg).toBe(false);
  });

  describe("予選/本戦の初期値", () => {
    it("開いたとき、最後に追加した対戦の予選/本戦が選ばれている", async () => {
      renderModal({
        onClose: vi.fn(),
        setMatches: vi.fn(),
        // 一覧では本戦が先に並んでいても、最後に追加したのは本戦
        matches: [
          stagedMatch("m2", "2026-12-12T15:00:00+09:00", { f: true }),
          stagedMatch("m1", "2026-12-12T10:00:00+09:00", { q: true }),
        ],
      });

      await screen.findByRole("checkbox", { name: "🏆 本戦" });
      expect(stageBox("🏆 本戦").checked).toBe(true);
      expect(stageBox("🎯 予選").checked).toBe(false);
    });

    it("対戦が無ければ何も選ばれていない", async () => {
      renderModal({ onClose: vi.fn(), setMatches: vi.fn(), matches: [] });

      await screen.findByRole("checkbox", { name: "🎯 予選" });
      expect(stageBox("🎯 予選").checked).toBe(false);
      expect(stageBox("🏆 本戦").checked).toBe(false);
    });

    it("開き直すと、そのときの最後の対戦から選び直す(閉じる前の選択は残さない)", async () => {
      const onClose = vi.fn();
      const setMatches = vi.fn();
      const first = [stagedMatch("m1", "2026-12-12T10:00:00+09:00", { q: true })];
      const { rerender } = renderModal({ onClose, setMatches, matches: first });

      await screen.findByRole("checkbox", { name: "🎯 予選" });
      expect(stageBox("🎯 予選").checked).toBe(true);

      // 本戦に切り替えたが、登録せずに閉じる
      fireEvent.click(stageBox("🎯 予選"));
      fireEvent.click(stageBox("🏆 本戦"));
      rerender(modalElement({ onClose, setMatches, matches: first, isOpen: false }));

      rerender(modalElement({ onClose, setMatches, matches: first, isOpen: true }));
      await screen.findByRole("checkbox", { name: "🎯 予選" });
      expect(stageBox("🎯 予選").checked).toBe(true);
      expect(stageBox("🏆 本戦").checked).toBe(false);

      // 別の画面で本戦の対戦が足されたあとに開けば、本戦が選ばれる
      const second = [...first, stagedMatch("m2", "2026-12-12T15:00:00+09:00", { f: true })];
      rerender(modalElement({ onClose, setMatches, matches: second, isOpen: false }));
      rerender(modalElement({ onClose, setMatches, matches: second, isOpen: true }));
      await screen.findByRole("checkbox", { name: "🏆 本戦" });
      expect(stageBox("🏆 本戦").checked).toBe(true);
      expect(stageBox("🎯 予選").checked).toBe(false);
    });

    it("登録後に開いたまま続けて入力するときは、登録した予選/本戦を残す", async () => {
      fetchOpponentMatchup.mockResolvedValue({
        count: 1,
        wins: 1,
        losses: 0,
        draws: 0,
        winRate: 1,
        winStreak: 1,
        environmentTitle: "現環境",
      });
      let body: { qualifying_round_flg?: boolean; final_tournament_flg?: boolean } = {};
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: RequestInit) => {
          if (String(url) === MATCHES && init?.method === "POST") {
            body = JSON.parse(String(init.body));
            return new Response(JSON.stringify(createdMatch), { status: 201, headers: json });
          }
          return new Response("[]", { headers: json });
        }),
      );
      const onClose = vi.fn();
      renderModal({ onClose, setMatches: vi.fn(), matches: [] });

      fireEvent.click(await screen.findByRole("checkbox", { name: "🎯 予選" }));
      await submitDefaultVictory();

      await screen.findByText("使用デッキとこの相手の相性");
      expect(body.qualifying_round_flg).toBe(true);
      expect(body.final_tournament_flg).toBe(false);
      // 背後のフォームはリセットされているが、予選は選ばれたまま
      // (シートが重なっているあいだ背後は aria-hidden になるので hidden も含めて引く)
      expect(onClose).not.toHaveBeenCalled();
      const behind = (role: string, name: string) =>
        screen.getByRole(role, { name, hidden: true }) as HTMLInputElement;
      expect(behind("switch", "不戦勝").checked).toBe(false);
      expect(behind("checkbox", "🎯 予選").checked).toBe(true);
      expect(behind("checkbox", "🏆 本戦").checked).toBe(false);
    });
  });
});

/*
 * 書きかけの入力(下書き)。シートを下へ引いて閉じた・ページが読み込み直されたあとでも、
 * 同じ記録で開けば続きから入力できる。
 */
describe("CreateMatchModal の下書き", () => {
  const RESTORED = "前回の入力の続きです";
  const memo = () => screen.getByRole("textbox", { name: /対戦メモ/ }) as HTMLTextAreaElement;
  const deckInput = () => screen.findByPlaceholderText("例）相手のデッキ") as Promise<HTMLInputElement>;
  const props = { onClose: vi.fn(), setMatches: vi.fn() };
  const typeMemo = async (value: string) => {
    await deckInput();
    fireEvent.change(memo(), { target: { value } });
  };

  it("閉じて開き直すと、続きから入力できる", async () => {
    stubFetch(() => new Response("{}"));
    const { rerender } = renderModal(props);
    expect(screen.queryByText(RESTORED)).toBeNull();

    fireEvent.change(await deckInput(), { target: { value: "サナ" } });
    fireEvent.change(memo(), { target: { value: "先に進化された" } });
    rerender(modalElement({ ...props, isOpen: false }));
    rerender(modalElement({ ...props, isOpen: true }));

    await screen.findByText(RESTORED);
    expect((await deckInput()).value).toBe("サナ");
    expect(memo().value).toBe("先に進化された");
  });

  it("ページが読み込み直されても残る。別の記録には出さない", async () => {
    stubFetch(() => new Response("{}"));
    renderModal(props);
    await typeMemo("途中のメモ");
    cleanup();

    const other = { ...record, id: "01KZNTTDTF88D814T7GQHGYNR2" };
    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <CreateMatchModal
          record={other}
          matches={null}
          setMatches={vi.fn()}
          isOpen
          onOpenChange={vi.fn()}
          onClose={vi.fn()}
        />
      </SWRConfig>,
    );
    await deckInput();
    expect(memo().value).toBe("");
    expect(screen.queryByText(RESTORED)).toBeNull();
    cleanup();

    renderModal(props);
    await screen.findByText(RESTORED);
    expect(memo().value).toBe("途中のメモ");
  });

  it("不戦勝を選んだ下書きは、そのまま作成できる形で戻る", async () => {
    let body: { default_victory_flg?: boolean; victory_flg?: boolean } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url) === MATCHES && init?.method === "POST") {
          body = JSON.parse(String(init.body));
          return new Response(JSON.stringify(createdMatch), { status: 201, headers: json });
        }
        return new Response("[]", { headers: json });
      }),
    );
    fetchOpponentMatchup.mockResolvedValue(null);
    renderModal(props);
    fireEvent.click(await screen.findByRole("switch", { name: "不戦勝" }));
    await waitFor(() => expect(isDisabled(submitButton())).toBe(false));
    cleanup();

    renderModal(props);
    await screen.findByText(RESTORED);
    expect((screen.getByRole("switch", { name: "不戦勝" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(submitButton());
    await waitFor(() => expect(body.default_victory_flg).toBe(true));
    expect(body.victory_flg).toBe(true);
  });

  it("作成できたら下書きは残らない", async () => {
    stubFetch(() => new Response(JSON.stringify(createdMatch), { status: 201, headers: json }));
    fetchOpponentMatchup.mockResolvedValue(null);
    const onClose = vi.fn();
    const { rerender } = renderModal({ ...props, onClose });
    await typeMemo("1戦目");
    await submitDefaultVictory();
    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).toBeNull();
    rerender(modalElement({ ...props, isOpen: false }));
    rerender(modalElement({ ...props, isOpen: true }));
    await deckInput();
    expect(memo().value).toBe("");
    expect(screen.queryByText(RESTORED)).toBeNull();

    // 次の対戦の入力は、また下書きに残る
    await typeMemo("2戦目");
    expect(readMatchDraft(RECORD_ID)?.memo).toBe("2戦目");
  });

  it("作成したあと開いたまま次を入力するときも、次の入力が下書きに残る", async () => {
    stubFetch(() => new Response(JSON.stringify(createdMatch), { status: 201, headers: json }));
    fetchOpponentMatchup.mockResolvedValue({
      count: 1,
      wins: 1,
      losses: 0,
      draws: 0,
      winRate: 1,
      winStreak: 1,
      environmentTitle: "現環境",
    });
    renderModal(props);
    await typeMemo("1戦目");
    await submitDefaultVictory();
    await screen.findByText("使用デッキとこの相手の相性");
    expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).toBeNull();

    const behind = screen.getByRole("textbox", { name: /対戦メモ/, hidden: true });
    expect((behind as HTMLTextAreaElement).value).toBe("");
    fireEvent.change(behind, { target: { value: "2戦目" } });
    expect(readMatchDraft(RECORD_ID)?.memo).toBe("2戦目");
  });

  it("登録が済んでから閉じるまでのあいだに打っても、登録済みの内容を下書きに戻さない", async () => {
    stubFetch(() => new Response(JSON.stringify(createdMatch), { status: 201, headers: json }));
    let finish: (value: null) => void = () => {};
    fetchOpponentMatchup.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const onClose = vi.fn();
    renderModal({ ...props, onClose });
    await typeMemo("1戦目");
    await submitDefaultVictory();
    await waitFor(() => expect(fetchOpponentMatchup).toHaveBeenCalled());

    await typeMemo("1戦目の続き");
    expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).toBeNull();

    finish(null);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).toBeNull();
  });

  it("作成に失敗したら、下書きは残す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubFetch(() => new Response(JSON.stringify({ error: "x" }), { status: 500, headers: json }));
    renderModal(props);
    await typeMemo("消えては困る");
    await submitDefaultVictory();
    await waitFor(() => expect(toastTitles()).toContain("対戦結果の追加に失敗"));

    expect(readMatchDraft(RECORD_ID)?.memo).toBe("消えては困る");
  });

  it("「入力を消す」で空に戻り、予選/本戦は最後の対戦から選び直す", async () => {
    stubFetch(() => new Response("{}"));
    const matches = [stagedMatch("m1", "2026-12-12T10:00:00+09:00", { q: true })];
    renderModal({ ...props, matches });
    await typeMemo("いらないメモ");
    fireEvent.click(stageBox("🎯 予選"));
    cleanup();

    renderModal({ ...props, matches });
    await screen.findByText(RESTORED);
    expect(stageBox("🎯 予選").checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "入力を消す" }));

    await waitFor(() => expect(screen.queryByText(RESTORED)).toBeNull());
    expect(memo().value).toBe("");
    expect(stageBox("🎯 予選").checked).toBe(true);
    expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).toBeNull();
  });
});

/*
 * 相手のデッキの候補。入力した文字で絞るとき、表記のほかに、アイコンのポケモン名でも当たる
 * (「ドラパ」と書いた候補も、アイコンがドラパルトなら「ドラパルト」で出る)。
 */
describe("CreateMatchModal の相手のデッキの候補", () => {
  const candidates = {
    limit: 50,
    data: [
      { opponents_deck_info: "ドラパ", pokemon_sprites: [{ id: "0887", position: 1 }], count: 3 },
      { opponents_deck_info: "サナ", pokemon_sprites: [{ id: "0282", position: 1 }], count: 2 },
    ],
  };
  const sprites = [
    { id: "0282", name: "サーナイト", image_url: "" },
    { id: "0887", name: "ドラパルト", image_url: "" },
  ];

  const stub = () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).startsWith("/api/matches/opponent_deck_candidates")) {
        return new Response(JSON.stringify(candidates), { headers: json });
      }
      if (String(url) === "/api/pokemon-sprites") return new Response(JSON.stringify(sprites), { headers: json });
      return new Response("[]", { headers: json });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };
  const spriteCalls = (fetchMock: ReturnType<typeof stub>) =>
    fetchMock.mock.calls.filter(([url]) => String(url) === "/api/pokemon-sprites");
  const candidateNames = () =>
    [...document.querySelectorAll("button")]
      .map((b) => b.textContent?.trim())
      .filter((t) => t === "ドラパ" || t === "サナ");

  it("表記に無くても、アイコンのポケモン名で候補が出る。ポケモン名の一覧は、打つまで取らない", async () => {
    const fetchMock = stub();
    renderModal({ onClose: vi.fn(), setMatches: vi.fn() });

    const input = await screen.findByPlaceholderText("例）ドラパ");
    await waitFor(() => expect(candidateNames()).toEqual(["ドラパ", "サナ"]));
    expect(spriteCalls(fetchMock)).toHaveLength(0);

    fireEvent.change(input, { target: { value: "どらぱると" } });
    await waitFor(() => expect(candidateNames()).toEqual(["ドラパ"]));
    expect(spriteCalls(fetchMock)).toHaveLength(1);

    fireEvent.change(input, { target: { value: "サーナイト" } });
    await waitFor(() => expect(candidateNames()).toEqual(["サナ"]));
  });

  it("表記でも、これまでどおり絞れる", async () => {
    stub();
    renderModal({ onClose: vi.fn(), setMatches: vi.fn() });

    const input = await screen.findByPlaceholderText("例）ドラパ");
    fireEvent.change(input, { target: { value: "さな" } });
    await waitFor(() => expect(candidateNames()).toEqual(["サナ"]));
  });
});
