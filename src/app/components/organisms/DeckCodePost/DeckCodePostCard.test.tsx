// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DeckCodePostCard from "@app/components/organisms/DeckCodePost/DeckCodePostCard";

import { DeckCodePostType } from "@app/types/deck_code_post";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

// 先読みした画面を捨てる呼び出し(サーバーアクション)は、呼ばれたことだけを見る
const { refreshPrefetchedPages } = vi.hoisted(() => ({ refreshPrefetchedPages: vi.fn() }));
vi.mock("@app/utils/routerCacheClient", () => ({ refreshPrefetchedPages }));

const POST: DeckCodePostType = {
  id: "post-1",
  published_at: "2026-09-20T00:00:00Z",
  unpublished_at: "0001-01-01T00:00:00Z",
  hidden: false,
  user: { id: "u1", name: "テスト", image_url: "", designation_tier: 0 },
  deck_id: "d1",
  deck_name: "リザードンex",
  pokemon_sprites: [
    { id: "0006", position: 1 },
    { id: "0025", position: 2 },
  ],
  deck_code_id: "dc1",
  code: "aaaaaa-bbbbbb-cccccc",
  ace_spec_card_id: "",
  ace_spec_card_name: "",
  ace_spec_image_url: "",
  like_count: 0,
  liked_by_me: false,
  import_count: 0,
  recent_likers: [],
};

beforeEach(() => {
  refreshPrefetchedPages.mockClear();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () => new Response("[]", { headers: { "content-type": "application/json" } }),
    ),
  );
});

// vitest の globals を切っているので、testing-library の自動 cleanup が効かない。
// 前のテストで開いたモーダル(portal)が残らないよう、ここで外す
afterEach(() => {
  cleanup();
});

describe("DeckCodePostCard", () => {
  // recent_likers は新しい順。重ねたアイコンは、新しくいいねした人ほど前面(z-index が大きい)に出す
  it("いいねした人のアイコンは、新しくいいねした人ほど前面に重なる", () => {
    const likers = ["新しい", "まんなか", "古い"].map((name, i) => ({
      id: `liker-${i}`,
      name,
      image_url: "",
      designation_tier: 0,
    }));
    render(<DeckCodePostCard post={{ ...POST, like_count: 3, recent_likers: likers }} viewerId="u2" />);

    const stack = screen.getByRole("button", { name: "いいねした人を見る" }).firstElementChild;
    const zIndexes = Array.from(stack?.children ?? []).map((el) => Number((el as HTMLElement).style.zIndex));
    expect(zIndexes).toEqual([3, 2, 1]);
  });

  // 「デッキ登録」で開くモーダルは createLazyModal 経由(押されてから読み込んでマウント)。
  // 初期値の反映が isOpen の変化頼みだと、この経路でだけアイコンが空のまま出る
  it("「デッキ登録」で開いたモーダルに、投稿のスプライトが初回から入る", async () => {
    render(<DeckCodePostCard post={POST} viewerId="u2" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "自分のデッキとして登録する" }));
    });

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => {
      const alts = Array.from(dialog.querySelectorAll("img")).map((img) => img.getAttribute("alt"));
      expect(alts).toContain("6");
      expect(alts).toContain("25");
    });
  });

  it("未ログインで「類似デッキ」を押すと、シートを開かずにログインを促す", async () => {
    const onRequireLogin = vi.fn();
    render(<DeckCodePostCard post={POST} viewerId={null} onRequireLogin={onRequireLogin} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "類似している入賞デッキを見る" }));
    });

    expect(onRequireLogin).toHaveBeenCalledWith("類似デッキを見るにはログインが必要です");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  // 公開デッキは他人のデッキなので、検索元を「あなたのデッキ」と呼ばない
  it("「類似デッキ」で投稿のデッキコードを引き、検索元を「このデッキ」と呼ぶ", async () => {
    const body = {
      source: {
        deckCode: POST.code,
        origin: "external",
        environmentId: "env1",
        environmentTitle: "テスト環境",
        archetype: { archetypeId: "a1", label: "リザードンex", sprites: ["0006"] },
        archetypeSkipped: false,
        placements: 0,
        unresolved: [],
      },
      similar: [
        {
          entryId: "e1",
          deckCode: "xxxxxx-yyyyyy-zzzzzz",
          similarity: 0.9,
          eventDate: "2026-09-20T00:00:00+09:00",
          prefectureName: "東京都",
          leagueName: "オープン",
          rank: 1,
          diffIn: ["ふしぎなアメ"],
          diffOut: ["ネストボール"],
          archetype: { archetypeId: "a1", label: "リザードンex", sprites: ["0006"] },
          sameArchetype: true,
          sameList: false,
          sameCode: false,
        },
      ],
      candidates: 10,
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const json = url.includes("/similar") ? body : [];
      return new Response(JSON.stringify(json), { headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<DeckCodePostCard post={POST} viewerId="u2" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "類似している入賞デッキを見る" }));
    });

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(dialog.textContent).toContain("このデッキの方が多い"));
    expect(dialog.textContent).not.toContain("あなたのデッキ");
    // 投稿された日(JST の暦日)の環境と比べる
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toContain(
      `/api/deckcards/${POST.code}/similar?date=2026-09-20`,
    );
  });

  // 一覧でカードを触ったはずみに個別ページへ飛ばないよう、デッキ名はリンクにしない
  it("個別ページへは「詳細」ボタンだけで行け、デッキ名はリンクにせず個別ページでだけ見出し(h1)にする", () => {
    const { container, unmount } = render(<DeckCodePostCard post={POST} viewerId={null} />);

    // 個別ページへ行けるのは「詳細」ボタンだけ(デッキ名は押しても飛ばない)
    const detailLinks = Array.from(container.querySelectorAll("a")).filter(
      (a) => a.getAttribute("href") === `/shared_decks/${POST.id}`,
    );
    expect(detailLinks.map((a) => a.textContent)).toEqual(["詳細"]);
    expect(screen.getByText(POST.deck_name).tagName).toBe("DIV");
    expect(screen.queryByRole("heading", { name: POST.deck_name })).toBeNull();
    unmount();

    // 個別ページでは「詳細」ボタンを出さない
    const detail = render(<DeckCodePostCard post={POST} viewerId={null} isDetailPage />);
    expect(screen.getByRole("heading", { level: 1, name: POST.deck_name })).toBeTruthy();
    expect(detail.container.querySelector(`a[href="/shared_decks/${POST.id}"]`)).toBeNull();
  });

  it("『30th CELEBRATION』より前に公開された投稿には類似デッキのボタンを出さない", () => {
    // 2026-09-15 23:30 JST(前の環境の最終日)
    render(<DeckCodePostCard post={{ ...POST, published_at: "2026-09-15T14:30:00Z" }} viewerId="u2" />);

    expect(screen.queryByRole("button", { name: "類似している入賞デッキを見る" })).toBeNull();
    // ほかの操作は残る
    expect(screen.getByRole("button", { name: "自分のデッキとして登録する" })).toBeTruthy();
  });

  /*
   * いいねは一覧・投稿者のページ・個別ページのどこからでも押せる。ほかのページに残っている描画
   * (ブラウザの「戻る」でそのまま出る)は押す前のままなので、成功したら捨てる。
   */
  describe("いいねのあと、ほかのページに残っている描画を捨てる", () => {
    const stubLike = (response: () => Response) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) =>
          String(url).endsWith("/like")
            ? response()
            : new Response("[]", { headers: { "content-type": "application/json" } }),
        ),
      );

    it("成功したら捨てる", async () => {
      const liked = { ...POST, liked_by_me: true, like_count: 1 };
      stubLike(
        () => new Response(JSON.stringify(liked), { headers: { "content-type": "application/json" } }),
      );
      const onChange = vi.fn();
      render(<DeckCodePostCard post={POST} viewerId="u2" onChange={onChange} />);

      fireEvent.click(screen.getByRole("button", { name: "いいね" }));

      await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(liked));
      expect(refreshPrefetchedPages).toHaveBeenCalledTimes(1);
    });

    it("失敗したら捨てない(何も変わっていない)", async () => {
      stubLike(() => new Response("", { status: 500 }));
      const onChange = vi.fn();
      render(<DeckCodePostCard post={POST} viewerId="u2" onChange={onChange} />);

      fireEvent.click(screen.getByRole("button", { name: "いいね" }));

      // 先に切り替えた表示を元に戻す
      await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(POST));
      expect(refreshPrefetchedPages).not.toHaveBeenCalled();
    });

    it("未ログインなら、送らず捨てもしない", () => {
      const onRequireLogin = vi.fn();
      render(<DeckCodePostCard post={POST} viewerId={null} onRequireLogin={onRequireLogin} />);

      fireEvent.click(screen.getByRole("button", { name: "いいね" }));

      expect(onRequireLogin).toHaveBeenCalled();
      expect(refreshPrefetchedPages).not.toHaveBeenCalled();
    });
  });
});
