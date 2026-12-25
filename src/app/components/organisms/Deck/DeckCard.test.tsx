// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DeckCard from "@app/components/organisms/Deck/DeckCard";

import { DeckGetByIdResponseType } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";

// バージョン一覧モーダルが、自分のデッキかどうか(戦績を出すか)の判定にセッションを見る
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u1" } } }),
}));

// jsdom は ResizeObserver を持たない。タグの候補行(HScrollRow)が溢れ判定に使う
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const json = { "content-type": "application/json" };

// デッキコードは必ず20桁(6-6-6 をハイフンでつないだ形)
const OLD_CODE = "aaaaaa-AAAAAA-aaaaaa";
const NEW_CODE = "gnLgHn-ZzZzZz-QQLLgg";

const version = (id: string, code: string) =>
  ({ id, deck_id: "D1", code, tags: [], pokemon_sprites: [] }) as unknown as DeckCodeType;

const oldVersion = version("V1", OLD_CODE);
const newVersion = version("V2", NEW_CODE);

// 一覧(Decks)が渡すデッキ。呼ぶたびに別のオブジェクトになる(取り直し・お気に入りの切り替えと同じ)
const deckWith = (latest: DeckCodeType) =>
  ({
    id: "D1",
    name: "テストデッキ",
    user_id: "u1",
    private_flg: true,
    pokemon_sprites: [],
    tags: [],
    latest_deck_code: latest,
    created_at: "2026-11-01T00:00:00+09:00",
    archived_at: "0001-01-01T00:00:00Z",
  }) as unknown as DeckGetByIdResponseType;

/*
 * 新しいバージョンの作成(POST /api/deckcodes)は newVersion を返す。
 * 公式サイトのデッキコード確認(deckIDCheck.php)は「有効」、ほか(きずな・タグなど)は空で返す。
 */
beforeEach(() => {
  let created = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u === "/api/deckcodes" && init?.method === "POST") {
        created = true;
        return new Response(JSON.stringify(newVersion), { status: 201, headers: json });
      }
      if (u.includes("deckIDCheck.php")) {
        return new Response(JSON.stringify({ result: 1 }), { headers: json });
      }
      if (u === "/api/decks/D1/deckcodes") {
        return new Response(JSON.stringify(created ? [newVersion, oldVersion] : [oldVersion]), {
          headers: json,
        });
      }

      return new Response("[]", { headers: json });
    }),
  );
});

afterEach(cleanup);

type CardProps = { deck: DeckGetByIdResponseType; refreshCount: number; view?: "list" | "gallery" };

// SWR のキャッシュはグローバルなので、テストごとに空のものを与える
const cardElement = ({ deck, refreshCount, view = "list" }: CardProps) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
    <DeckCard
      deckData={deck}
      deckcodeData={deck.latest_deck_code}
      refreshCount={refreshCount}
      onRemove={() => {}}
      enableShowDeckModal
      view={view}
    />
  </SWRConfig>
);

// カードをタップしてデッキ情報モーダルを開く(モーダルは遅延読み込みなので現れるまで待つ)
const openDeckModal = async () => {
  fireEvent.click(screen.getByText("テストデッキ"));

  return await screen.findByRole("dialog", {}, { timeout: 5000 });
};

describe("DeckCard", () => {
  /*
   * ブラウザの「戻る」では一覧の初期データが使い回され、カードは古いデッキで描かれる。
   * 一覧はマウント直後に取り直して差し替える(refreshCount が増える)。
   * カードが初期値しか見ていなかったため、デッキ詳細ページで新しいバージョンを作って戻ると、
   * 自動で開き直したデッキ情報モーダルが前のバージョンを出したままになっていた。
   */
  it("一覧が取り直したら、開いているデッキ情報モーダルも取り直したバージョンを出す", async () => {
    const { rerender } = render(cardElement({ deck: deckWith(oldVersion), refreshCount: 0 }));
    const dialog = await openDeckModal();
    expect(dialog.textContent).toContain(OLD_CODE);

    rerender(cardElement({ deck: deckWith(newVersion), refreshCount: 1 }));

    await waitFor(() => expect(dialog.textContent).toContain(NEW_CODE));
    expect(dialog.textContent).not.toContain(OLD_CODE);
  });

  /*
   * お気に入りの切り替えでも一覧はデッキのオブジェクトを作り直して渡すが、一覧は
   * カードのモーダルで作ったバージョンを知らない。渡されるデータが変わるたびに入れ直すと、
   * 作ったばかりのバージョンが古いものへ戻ってしまう。
   */
  it("取り直し以外で渡すデータが変わっても、モーダルで作ったバージョンを古いものへ戻さない", async () => {
    const { rerender } = render(cardElement({ deck: deckWith(oldVersion), refreshCount: 0 }));
    const dialog = await openDeckModal();

    fireEvent.click(within(dialog).getByRole("button", { name: /新バージョン/ }));
    const input = (await screen.findByLabelText("デッキコード")) as HTMLInputElement;
    fireEvent.change(input, { target: { value: NEW_CODE } });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "作成" }).hasAttribute("disabled")).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: "作成" }));
    await waitFor(() => expect(dialog.textContent).toContain(NEW_CODE));

    // お気に入りの切り替え: 一覧の手元にある(古いバージョンの)デッキを作り直して渡す
    rerender(cardElement({ deck: deckWith(oldVersion), refreshCount: 0 }));

    expect(dialog.textContent).toContain(NEW_CODE);
    expect(dialog.textContent).not.toContain(OLD_CODE);
  });

  /*
   * 取り直しの要求はマウント直後に出る。応答が遅いと、その前にモーダルで作ったバージョンを
   * 「作る前の内容」で上書きしてしまい、作ったばかりのバージョンが前のものへ戻っていた。
   */
  it("モーダルで作ったあとに届いた取り直しで、作ったバージョンを古いものへ戻さない", async () => {
    const { rerender } = render(cardElement({ deck: deckWith(oldVersion), refreshCount: 0 }));
    const dialog = await openDeckModal();

    fireEvent.click(within(dialog).getByRole("button", { name: /新バージョン/ }));
    const input = (await screen.findByLabelText("デッキコード")) as HTMLInputElement;
    fireEvent.change(input, { target: { value: NEW_CODE } });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "作成" }).hasAttribute("disabled")).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: "作成" }));
    await waitFor(() => expect(dialog.textContent).toContain(NEW_CODE));

    // 作る前に出していた取り直しが、いまごろ届く(中身は作る前の古いバージョン)
    rerender(cardElement({ deck: deckWith(oldVersion), refreshCount: 1 }));

    expect(dialog.textContent).toContain(NEW_CODE);
    expect(dialog.textContent).not.toContain(OLD_CODE);
  });
  /*
   * 対戦記録が無いデッキは戦績が null で渡る。取得中・取得失敗も null なので、
   * 区別しないと記録のあるデッキに「対戦なし」「まだ対戦記録がありません」と出てしまう。
   */
  describe("戦績の取得状態", () => {
    const statusCard = (
      usageStatus: "ready" | "loading" | "failed" | undefined,
      view: "list" | "gallery",
    ) => (
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <DeckCard
          deckData={deckWith(oldVersion)}
          deckcodeData={oldVersion}
          deckUsageStat={null}
          usageStatus={usageStatus}
          onRemove={() => {}}
          enableShowDeckModal={false}
          view={view}
        />
      </SWRConfig>
    );

    const expand = () =>
      fireEvent.click(screen.getByRole("button", { name: "デッキコード・戦績を開く" }));

    it("取得できていて戦績が無ければ「対戦なし」「まだ対戦記録がありません」を出す", () => {
      render(statusCard(undefined, "list"));

      expect(screen.getByText("対戦なし")).toBeTruthy();
      expect(screen.queryByText("戦績を読み込み中")).toBeNull();

      expand();
      expect(screen.getByText("まだ対戦記録がありません")).toBeTruthy();
    });

    it("取得中は「対戦なし」「まだ対戦記録がありません」と言わない(リスト)", () => {
      render(statusCard("loading", "list"));

      expect(screen.queryByText("対戦なし")).toBeNull();
      expect(screen.getAllByText("戦績を読み込み中").length).toBeGreaterThan(0);

      expand();
      expect(screen.queryByText("まだ対戦記録がありません")).toBeNull();
    });

    it("取得に失敗したら、記録が無いとは言わず取得できなかったと伝える(リスト)", () => {
      render(statusCard("failed", "list"));

      expect(screen.queryByText("対戦なし")).toBeNull();
      expect(screen.getByText("戦績を取得できず")).toBeTruthy();

      expand();
      expect(screen.queryByText("まだ対戦記録がありません")).toBeNull();
      expect(screen.getByText("戦績を取得できませんでした")).toBeTruthy();
    });

    it("ギャラリー表示でも、取得中・失敗のあいだは「まだ対戦記録がありません」と言わない", () => {
      const { rerender } = render(statusCard("loading", "gallery"));
      expand();
      expect(screen.queryByText("まだ対戦記録がありません")).toBeNull();
      expect(screen.getByText("戦績を読み込み中")).toBeTruthy();

      rerender(statusCard("failed", "gallery"));
      expect(screen.queryByText("まだ対戦記録がありません")).toBeNull();
      expect(screen.getByText("戦績を取得できませんでした")).toBeTruthy();

      rerender(statusCard("ready", "gallery"));
      expect(screen.getByText("まだ対戦記録がありません")).toBeTruthy();
    });
  });

  /*
   * 対戦単位で集計から外した対戦(match.ignore_stats_flg)は戦績の数に入らない。外した対戦しか無い
   * デッキは対戦数が 0 で届くので、件数を見ないと「まだ対戦記録がありません」と事実に反する案内が出る。
   */
  describe("集計から外した対戦", () => {
    const usage = (count: number, ignoredMatchCount: number) =>
      ({
        deck_id: "deck-1",
        name: "デッキ",
        count,
        usage_rate: 0,
        wins: count,
        losses: 0,
        win_rate: count > 0 ? 1 : 0,
        game_count: 0,
        go_first_count: 0,
        go_second_count: 0,
        go_first_rate: 0,
        go_first_wins: 0,
        go_first_win_rate: 0,
        go_second_wins: 0,
        go_second_win_rate: 0,
        ignored_match_count: ignoredMatchCount,
        pokemon_sprites: [],
      }) as unknown as NonNullable<React.ComponentProps<typeof DeckCard>["deckUsageStat"]>;

    const card = (count: number, ignoredMatchCount: number, view: "list" | "gallery") => (
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <DeckCard
          deckData={deckWith(oldVersion)}
          deckcodeData={oldVersion}
          deckUsageStat={usage(count, ignoredMatchCount)}
          usageStatus="ready"
          onRemove={() => {}}
          enableShowDeckModal={false}
          view={view}
        />
      </SWRConfig>
    );

    const expand = () =>
      fireEvent.click(screen.getByRole("button", { name: "デッキコード・戦績を開く" }));

    it.each(["list", "gallery"] as const)(
      "外した対戦しか無いデッキは、記録が無いとは言わず件数を伝える(%s)",
      (view) => {
        render(card(0, 2, view));
        expand();

        expect(screen.queryByText("まだ対戦記録がありません")).toBeNull();
        expect(screen.getByText("集計対象外の対戦のみ2件です")).toBeTruthy();
      },
    );

    it.each(["list", "gallery"] as const)(
      "戦績があるデッキでは、外した件数を添える(%s)",
      (view) => {
        render(card(3, 1, view));
        expand();

        expect(screen.getByText("集計対象外の対戦1件を除いて集計しています")).toBeTruthy();
        expect(screen.queryByText("集計対象外の対戦のみ1件です")).toBeNull();
      },
    );
  });
});

/*
 * カードの右上の日付。ふだんは登録日。一覧を最近使った順で取ったとき(上流が last_used_on を返す)は、
 * 並びの理由が分かるよう、最後に使った日に替える。
 */
describe("DeckCard の右上の日付", () => {
  const show = (lastUsedOn: string | undefined, view: "list" | "gallery" = "list") =>
    render(cardElement({ deck: { ...deckWith(oldVersion), last_used_on: lastUsedOn }, refreshCount: 0, view }));

  it("ふだん(項目が無い)は登録日", () => {
    for (const view of ["list", "gallery"] as const) {
      show(undefined, view);
      expect(screen.getByText("2026年11月1日(日)")).toBeTruthy();
      expect(screen.queryByText(/最終使用|まだ使っていません/)).toBeNull();
      cleanup();
    }
  });

  it("最近使った順の一覧では、最後に使った日を出す(登録日は出さない)", () => {
    for (const view of ["list", "gallery"] as const) {
      show("2026-12-20", view);
      expect(screen.getByText("最終使用 2026年12月20日(日)")).toBeTruthy();
      expect(screen.queryByText("2026年11月1日(日)")).toBeNull();
      cleanup();
    }
  });

  it("一度も使っていないデッキは、そう書く", () => {
    show("");
    expect(screen.getByText("まだ使っていません")).toBeTruthy();
    expect(screen.queryByText("2026年11月1日(日)")).toBeNull();
  });

  it("読めない値なら登録日のまま", () => {
    show("not-a-date");
    expect(screen.getByText("2026年11月1日(日)")).toBeTruthy();
    expect(screen.queryByText(/最終使用/)).toBeNull();
  });
});
