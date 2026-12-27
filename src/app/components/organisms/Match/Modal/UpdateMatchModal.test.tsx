// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import UpdateMatchModal from "@app/components/organisms/Match/Modal/UpdateMatchModal";

import { MatchGetResponseType } from "@app/types/match";
import { MATCH_EDIT_DRAFTS_KEY } from "@app/utils/matchDraft";

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }),
}));
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));

// 取り直しはサーバーアクションを呼ぶので、呼んだことだけを見る
const { refreshRecordingNow } = vi.hoisted(() => ({ refreshRecordingNow: vi.fn() }));
vi.mock("@app/utils/recordingNowClient", () => ({ refreshRecordingNow }));

// 完了・失敗の通知(addToast)だけを差し替える。他の HeroUI の部品は本物を使う
vi.mock("@heroui/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@heroui/react")>()),
  addToast: vi.fn(() => "toast-1"),
  closeToast: vi.fn(),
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
  refreshRecordingNow.mockClear();
  // 書きかけの編集(下書き)を次のテストへ持ち越さない
  window.localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const json = { "content-type": "application/json" };

// BO1 の通常の対戦(更新に要る入力はすべて埋まっている)
const bo1Match = (
  id: string,
  stage: { q?: boolean; f?: boolean },
): MatchGetResponseType =>
  ({
    id,
    created_at: "2026-12-12T10:00:00+09:00",
    record_id: "r1",
    deck_id: "deck-1",
    deck_code_id: "",
    user_id: "u1",
    opponents_user_id: "",
    bo3_flg: false,
    group_match_flg: false,
    qualifying_round_flg: stage.q ?? false,
    final_tournament_flg: stage.f ?? false,
    default_victory_flg: false,
    default_defeat_flg: false,
    victory_flg: true,
    draw_flg: false,
    group_match_victory_flg: false,
    opponents_deck_info: "サーナイトex",
    memo: "",
    games: [
      {
        id: "g1",
        created_at: "2026-12-12T10:00:00+09:00",
        match_id: id,
        user_id: "u1",
        go_first: true,
        winnging_flg: true,
        your_prize_cards: 6,
        opponents_prize_cards: 3,
        memo: "",
      },
    ],
    pokemon_sprites: [],
    tags: [],
  }) as unknown as MatchGetResponseType;

const modalElement = (
  match: MatchGetResponseType | null,
  isOpen = true,
  focusMemoLine: string | null = null,
) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
    <UpdateMatchModal
      match={match}
      setMatches={vi.fn()}
      isOpen={isOpen}
      onOpenChange={vi.fn()}
      onClose={vi.fn()}
      focusMemoLine={focusMemoLine}
    />
  </SWRConfig>
);

const stageBox = (name: "🎯 予選" | "🏆 本戦") =>
  screen.getByRole("checkbox", { name }) as HTMLInputElement;
const updateButton = () => screen.getByRole("button", { name: "更新" });
const isDisabled = (el: HTMLElement) =>
  el.hasAttribute("disabled") || el.getAttribute("data-disabled") === "true";

describe("UpdateMatchModal の予選/本戦", () => {
  /*
   * 予選/本戦は CheckboxGroup の中にあり、グループの中では各 Checkbox の isSelected が無視される。
   * 以前は isSelected で渡していたため、予選や本戦の付いた対戦を開いても未選択に見えていた。
   */
  it("開いたとき、対戦の予選/本戦が選ばれて見える", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    render(modalElement(bo1Match("m1", { q: true })));

    await screen.findByRole("checkbox", { name: "🎯 予選" });
    expect(stageBox("🎯 予選").checked).toBe(true);
    expect(stageBox("🏆 本戦").checked).toBe(false);
  });

  /*
   * BO1 の対戦では BO3 のタブは押せない(登録済みの対戦の形式は変えられない)。以前はこのタブを
   * 「BO3(準備中)」と出していたが、BO3 は対戦の追加で使えるので、準備中ではない。
   */
  it("BO1 の対戦を開いても、BO3 のタブを「準備中」とは出さない", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    render(modalElement(bo1Match("m1", { q: true })));

    const bo3 = await screen.findByRole("tab", { name: "BO3" });
    expect(isDisabled(bo3)).toBe(true);
    expect(screen.queryByText(/準備中/)).toBeNull();
  });

  it("別の対戦を開き直すと、その対戦の予選/本戦に選び直す", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    const { rerender } = render(modalElement(bo1Match("m1", { q: true })));
    await screen.findByRole("checkbox", { name: "🎯 予選" });

    rerender(modalElement(bo1Match("m1", { q: true }), false));
    rerender(modalElement(bo1Match("m2", { f: true }), true));

    await waitFor(() => expect(stageBox("🏆 本戦").checked).toBe(true));
    expect(stageBox("🎯 予選").checked).toBe(false);
  });

  it("選ばれている予選を1回押せば外れ、その内容で更新を送る", async () => {
    let body: { qualifying_round_flg?: boolean; final_tournament_flg?: boolean } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url) === "/api/matches/m1" && init?.method === "PUT") {
          body = JSON.parse(String(init.body));
          return new Response(JSON.stringify(bo1Match("m1", {})), { headers: json });
        }
        return new Response("[]", { headers: json });
      }),
    );
    render(modalElement(bo1Match("m1", { q: true })));

    fireEvent.click(await screen.findByRole("checkbox", { name: "🎯 予選" }));
    expect(stageBox("🎯 予選").checked).toBe(false);

    await waitFor(() => expect(isDisabled(updateButton())).toBe(false));
    fireEvent.click(updateButton());

    await waitFor(() => expect(body.qualifying_round_flg).toBe(false));
    expect(body.final_tournament_flg).toBe(false);
  });
});

// 直さないと、画面下の「続きを記録」バーに直す前の勝敗が残る
describe("UpdateMatchModal の記録中の取り直し", () => {
  const update = async (status: number) => {
    const put = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url) === "/api/matches/m1" && init?.method === "PUT") {
          put();
          return new Response(JSON.stringify(bo1Match("m1", {})), { status, headers: json });
        }
        return new Response("[]", { headers: json });
      }),
    );
    render(modalElement(bo1Match("m1", { q: true })));
    fireEvent.click(await screen.findByRole("checkbox", { name: "🎯 予選" }));
    await waitFor(() => expect(isDisabled(updateButton())).toBe(false));
    expect(refreshRecordingNow).not.toHaveBeenCalled();
    fireEvent.click(updateButton());
    await waitFor(() => expect(put).toHaveBeenCalled());
  };

  it("更新できたら、記録中の勝敗を取り直す", async () => {
    await update(200);
    await waitFor(() => expect(refreshRecordingNow).toHaveBeenCalledTimes(1));
  });

  it("更新に失敗したら、取り直さない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await update(500);
    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(refreshRecordingNow).not.toHaveBeenCalled();
  });
});

describe("UpdateMatchModal の「この対戦を戦績集計に含めない」", () => {
  const ignoreSwitch = () =>
    screen.getByRole("switch", { name: "この対戦を戦績集計から除外する" }) as HTMLInputElement;

  it("開いたとき、対戦の集計からの除外が反映されている", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    render(modalElement({ ...bo1Match("m1", {}), ignore_stats_flg: true }));

    await screen.findByRole("switch", { name: "この対戦を戦績集計から除外する" });
    expect(ignoreSwitch().checked).toBe(true);
  });

  it("上流が項目を返さない対戦は、含める扱いで開く", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    render(modalElement(bo1Match("m1", {})));

    await screen.findByRole("switch", { name: "この対戦を戦績集計から除外する" });
    expect(ignoreSwitch().checked).toBe(false);
    // 何も変えていなければ更新は押せない
    expect(isDisabled(updateButton())).toBe(true);
  });

  it("切り替えだけで更新でき、その値を送る", async () => {
    let body: { ignore_stats_flg?: boolean } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url) === "/api/matches/m1" && init?.method === "PUT") {
          body = JSON.parse(String(init.body));
          return new Response(JSON.stringify({ ...bo1Match("m1", {}), ignore_stats_flg: true }), {
            headers: json,
          });
        }
        return new Response("[]", { headers: json });
      }),
    );
    render(modalElement(bo1Match("m1", {})));

    fireEvent.click(await screen.findByRole("switch", { name: "この対戦を戦績集計から除外する" }));
    expect(ignoreSwitch().checked).toBe(true);

    await waitFor(() => expect(isDisabled(updateButton())).toBe(false));
    fireEvent.click(updateButton());

    await waitFor(() => expect(body.ignore_stats_flg).toBe(true));
  });
});

/*
 * 記録の詳細画面の「次に向けて」から開いたとき。メモ欄の下の「＋次に試すこと」を押したのと
 * 同じ形でメモを用意する(行が無ければ足し、あれば足さない)。
 */
describe("UpdateMatchModal をメモの行の型を指定して開く", () => {
  const LINE = "次に試すこと：";
  const memoBox = async () =>
    (await screen.findByPlaceholderText("対戦のメモを残そう")) as HTMLTextAreaElement;

  // jsdom には scrollIntoView が無い。メモ欄へ送る呼び出しを受けられるようにする
  const scrollIntoView = vi.fn();
  const original = Element.prototype.scrollIntoView;

  beforeEach(() => {
    scrollIntoView.mockClear();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    Element.prototype.scrollIntoView = original;
  });

  it("メモが空なら、その行だけを用意する", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    render(modalElement(bo1Match("m1", {}), true, LINE));

    expect((await memoBox()).value).toBe(LINE);
  });

  it("メモがあれば、その下の行に足す", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    render(modalElement({ ...bo1Match("m1", {}), memo: "事故" }, true, LINE));

    expect((await memoBox()).value).toBe(`事故\n${LINE}`);
  });

  it("もうその行があれば、足さない", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    const memo = `${LINE}先にボスを使う\n事故`;
    render(modalElement({ ...bo1Match("m1", {}), memo }, true, LINE));

    expect((await memoBox()).value).toBe(memo);
  });

  it("開き終えたら、メモ欄まで送ってその行の末尾にカーソルを置く", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    const memo = `${LINE}先にボスを使う\n事故`;
    render(modalElement({ ...bo1Match("m1", {}), memo }, true, LINE));

    const box = await memoBox();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled(), { timeout: 2000 });

    expect(document.activeElement).toBe(box);
    const end = `${LINE}先にボスを使う`.length;
    expect([box.selectionStart, box.selectionEnd]).toEqual([end, end]);
  });

  it("指定が無ければ、メモはそのままで、メモ欄へも送らない", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    render(modalElement({ ...bo1Match("m1", {}), memo: "事故" }));

    expect((await memoBox()).value).toBe("事故");
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

describe("UpdateMatchModal を続けて開く", () => {
  // シートを下へ引いて閉じたときは、Modal の onClose を通らない(isOpen だけが false になる)
  it("不戦勝の対戦を閉じたあとに通常の対戦を開いても、その対戦の勝敗が選ばれている", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: json })));
    const walkover = {
      ...bo1Match("m1", {}),
      default_victory_flg: true,
      opponents_deck_info: "",
      games: [],
    } as unknown as MatchGetResponseType;
    const { rerender } = render(modalElement(walkover));
    await waitFor(() =>
      expect((screen.getByRole("switch", { name: "不戦勝" }) as HTMLInputElement).checked).toBe(true),
    );

    rerender(modalElement(walkover, false));
    rerender(modalElement(bo1Match("m2", {}), true));

    await waitFor(() =>
      expect((screen.getByRole("switch", { name: "不戦勝" }) as HTMLInputElement).checked).toBe(false),
    );
    // 勝敗・先攻/後攻が未選択に戻っていると、メモを直しても更新できない
    expect(isDisabled(updateButton())).toBe(true);
    fireEvent.change(await screen.findByPlaceholderText("対戦のメモを残そう"), {
      target: { value: "メモ" },
    });
    await waitFor(() => expect(isDisabled(updateButton())).toBe(false));
  });
});

/*
 * 書きかけの編集(下書き)。シートを下へ引いて閉じた・ページが読み込み直されたあとでも、
 * 同じ対戦を開けば続きから編集できる。
 */
describe("UpdateMatchModal の下書き", () => {
  const RESTORED = "前回の編集の続きです";
  const LINE = "次に試すこと：";
  const memoBox = async () =>
    (await screen.findByPlaceholderText("対戦のメモを残そう")) as HTMLTextAreaElement;
  const typeMemo = async (value: string) =>
    fireEvent.change(await memoBox(), { target: { value } });
  const stored = () => window.localStorage.getItem(MATCH_EDIT_DRAFTS_KEY);
  const stubOk = (respond?: () => Response) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) =>
        init?.method === "PUT" && respond ? respond() : new Response("[]", { headers: json }),
      ),
    );

  const original = Element.prototype.scrollIntoView;
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    Element.prototype.scrollIntoView = original;
  });

  it("閉じて開き直すと、続きから編集でき、そのまま更新できる", async () => {
    stubOk();
    const match = bo1Match("m1", {});
    const { rerender } = render(modalElement(match));
    expect((await memoBox()).value).toBe("");
    expect(screen.queryByText(RESTORED)).toBeNull();

    await typeMemo("先に進化された");
    rerender(modalElement(match, false));
    rerender(modalElement(match, true));

    await screen.findByText(RESTORED);
    expect((await memoBox()).value).toBe("先に進化された");
    expect(isDisabled(updateButton())).toBe(false);
  });

  it("ページが読み込み直されても残る。別の対戦には出さない", async () => {
    stubOk();
    render(modalElement(bo1Match("m1", {})));
    await typeMemo("途中のメモ");
    cleanup();

    render(modalElement(bo1Match("m2", {})));
    expect((await memoBox()).value).toBe("");
    expect(screen.queryByText(RESTORED)).toBeNull();
    cleanup();

    render(modalElement(bo1Match("m1", {})));
    await screen.findByText(RESTORED);
    expect((await memoBox()).value).toBe("途中のメモ");
  });

  it("開いただけ・元の内容に打ち直しただけでは、下書きを残さない", async () => {
    stubOk();
    render(modalElement(bo1Match("m1", {})));
    await memoBox();
    expect(stored()).toBeNull();

    await typeMemo("a");
    expect(stored()).not.toBeNull();
    await typeMemo("");
    expect(stored()).toBeNull();
  });

  it("下書きを書いたあとに対戦が直されていたら、下書きは使わない", async () => {
    stubOk();
    render(modalElement(bo1Match("m1", {})));
    await typeMemo("古い内容の上に書いたメモ");
    cleanup();

    // 別の端末で相手のデッキが直された
    const changed = { ...bo1Match("m1", {}), opponents_deck_info: "ドラパルトex" };
    render(modalElement(changed as MatchGetResponseType));
    expect((await memoBox()).value).toBe("");
    expect(screen.queryByText(RESTORED)).toBeNull();
    await waitFor(() => expect(stored()).toBeNull());
  });

  it("「元に戻す」で保存済みの内容に戻り、下書きは消える", async () => {
    stubOk();
    render(modalElement(bo1Match("m1", {})));
    await typeMemo("いらない変更");
    cleanup();

    render(modalElement(bo1Match("m1", {})));
    await screen.findByText(RESTORED);
    fireEvent.click(screen.getByRole("button", { name: "元に戻す" }));

    await waitFor(() => expect(screen.queryByText(RESTORED)).toBeNull());
    expect((await memoBox()).value).toBe("");
    expect(stored()).toBeNull();
    expect(isDisabled(updateButton())).toBe(true);
  });

  it("更新できたら下書きは残らない。失敗したら残す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let failing = true;
    stubOk(() =>
      failing
        ? new Response(JSON.stringify({ message: "x" }), { status: 500, headers: json })
        : new Response(JSON.stringify(bo1Match("m1", {})), { headers: json }),
    );
    render(modalElement(bo1Match("m1", {})));
    await typeMemo("メモ");

    fireEvent.click(updateButton());
    await waitFor(() => expect(isDisabled(updateButton())).toBe(false));
    expect(stored()).not.toBeNull();

    failing = false;
    fireEvent.click(updateButton());
    await waitFor(() => expect(refreshRecordingNow).toHaveBeenCalled());
    expect(stored()).toBeNull();
  });

  it("行の型を指定して開いただけでは残さない。その行に書き足したら残す", async () => {
    stubOk();
    render(modalElement(bo1Match("m1", {}), true, LINE));
    expect((await memoBox()).value).toBe(LINE);
    expect(stored()).toBeNull();

    await typeMemo(LINE + "ベンチを絞る");
    cleanup();

    render(modalElement(bo1Match("m1", {})));
    await screen.findByText(RESTORED);
    expect((await memoBox()).value).toBe(LINE + "ベンチを絞る");
  });

  it("行の型を指定して開き、足された行を消して元の内容に戻したら、下書きを残さない", async () => {
    stubOk();
    render(modalElement(bo1Match("m1", {}), true, LINE));
    await typeMemo(LINE + "a");
    expect(stored()).not.toBeNull();

    await typeMemo("");
    expect(stored()).toBeNull();
  });

  it("不戦勝に切り替えた下書きは、そのまま更新できる形で戻る", async () => {
    let body: { default_victory_flg?: boolean; victory_flg?: boolean; games?: unknown[] } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "PUT") {
          body = JSON.parse(String(init.body));
          return new Response(JSON.stringify(bo1Match("m1", {})), { headers: json });
        }
        return new Response("[]", { headers: json });
      }),
    );
    const lost = { ...bo1Match("m1", {}), victory_flg: false } as MatchGetResponseType;
    render(modalElement(lost));
    fireEvent.click(await screen.findByRole("switch", { name: "不戦勝" }));
    await waitFor(() => expect(isDisabled(updateButton())).toBe(false));
    cleanup();

    render(modalElement(lost));
    await screen.findByText(RESTORED);
    expect((screen.getByRole("switch", { name: "不戦勝" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(updateButton());
    await waitFor(() => expect(body.default_victory_flg).toBe(true));
    expect(body.victory_flg).toBe(true);
    expect(body.games).toEqual([]);
  });
});
