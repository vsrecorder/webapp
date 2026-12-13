// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import UpdateMatchModal from "@app/components/organisms/Match/Modal/UpdateMatchModal";

import { MatchGetResponseType } from "@app/types/match";

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }),
}));
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));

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

const modalElement = (match: MatchGetResponseType | null, isOpen = true) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
    <UpdateMatchModal
      match={match}
      setMatches={vi.fn()}
      isOpen={isOpen}
      onOpenChange={vi.fn()}
      onClose={vi.fn()}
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
