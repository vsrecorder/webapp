// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import UpdateDeckModal from "@app/components/organisms/Deck/Modal/UpdateDeckModal";

import { DeckGetByIdResponseType } from "@app/types/deck";

// 完了・失敗の通知(addToast)だけを差し替える。他の HeroUI の部品は本物を使う
const addToast = vi.hoisted(() =>
  vi.fn<(props: { title?: unknown; description?: unknown }) => string>(() => "toast-1"),
);
vi.mock("@heroui/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@heroui/react")>()),
  addToast,
  closeToast: vi.fn(),
}));
// 取り直しはサーバーアクションを呼ぶので、呼んだことだけを見る
const { refreshRecordingNow } = vi.hoisted(() => ({ refreshRecordingNow: vi.fn() }));
vi.mock("@app/utils/recordingNowClient", () => ({ refreshRecordingNow }));

const toastTitles = () => addToast.mock.calls.map(([props]) => props.title);

// jsdom は ResizeObserver を持たない。タグの候補行(HScrollRow)が溢れ判定に使う
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

// アイコン一覧(/api/pokemon-sprites)・タグ一覧(/api/tags)とも、ここでは空で返しておく。
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () => new Response("[]", { headers: { "content-type": "application/json" } }),
    ),
  );
});

// vitest.config.ts は globals を有効にしていないため、testing-library の
// 自動クリーンアップが登録されない。明示的に消さないと前のテストのモーダルが
// DOM に残り、次のテストの getBy* が「複数見つかった」で落ちる。
afterEach(() => {
  cleanup();
  addToast.mockClear();
  refreshRecordingNow.mockClear();
});

const deck = {
  id: "01KZNTTDTF88D814T7GQHGYNTX",
  name: "テストデッキ",
  user_id: "u1",
  private_flg: true,
  pokemon_sprites: [],
  tags: [],
} as unknown as DeckGetByIdResponseType;

// errorMessage にも「デッキ名」が出るため、ラベルは完全一致で引く
const deckNameInput = () => screen.getByLabelText("デッキ名") as HTMLInputElement;

const renderModal = (props: { deck: DeckGetByIdResponseType | null; isOpen: boolean }) =>
  render(
    <UpdateDeckModal
      deck={props.deck}
      setDeck={() => {}}
      isOpen={props.isOpen}
      onOpenChange={() => {}}
    />,
  );

describe("UpdateDeckModal", () => {
  // デッキ詳細モーダル(ShowDeckModal)は createLazyModal 経由で、開かれてから初めて
  // マウントされる。その中に置かれているこのモーダルも、deck が既にある状態で
  // マウントされる。入力欄への入れ直しが「deck の参照が変わったとき」頼みだと、
  // この経路でだけデッキ名が空のままになり、name が空のまま更新できてしまう
  // (上流が400を返す)
  it("開いた状態でマウントされてもデッキ名が入る", () => {
    renderModal({ deck, isOpen: true });

    expect(deckNameInput().value).toBe("テストデッキ");
  });

  it("デッキがある状態で閉じたままマウントし、その後開いてもデッキ名が入る", () => {
    const { rerender } = renderModal({ deck, isOpen: false });

    rerender(
      <UpdateDeckModal deck={deck} setDeck={() => {}} isOpen onOpenChange={() => {}} />,
    );

    expect(deckNameInput().value).toBe("テストデッキ");
  });

  it("デッキが後から届いた場合もデッキ名が入る", () => {
    const { rerender } = renderModal({ deck: null, isOpen: true });

    rerender(
      <UpdateDeckModal deck={deck} setDeck={() => {}} isOpen onOpenChange={() => {}} />,
    );

    expect(deckNameInput().value).toBe("テストデッキ");
  });

  // タグ管理中に閉じる手段を全部塞ぐと、「管理を終了」を押すまで抜けられなくなる。
  // タグの削除は確認を挟んで即時反映されるので、閉じても失われる編集は無い
  it("タグ管理中でも閉じる導線が残る", async () => {
    // 「タグを管理」は自分のタグが1つ以上あるときだけ出る
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        String(url).includes("/presets")
          ? new Response("[]", { headers: { "content-type": "application/json" } })
          : new Response(
              JSON.stringify([
                {
                  id: "t1",
                  created_at: "2026-09-01T00:00:00Z",
                  name: "大会用",
                  color: "",
                  text_color: "",
                  preset_flg: false,
                },
              ]),
              { headers: { "content-type": "application/json" } },
            ),
      ),
    );
    // タグ一覧は SWR のグローバルキャッシュに載るので、このテストだけ空のものを与える
    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <UpdateDeckModal deck={deck} setDeck={() => {}} isOpen onOpenChange={() => {}} />
      </SWRConfig>,
    );

    const manage = await screen.findByRole("button", { name: "タグを管理" });
    fireEvent.click(manage);
    expect(screen.getByRole("button", { name: "管理を終了" })).toBeTruthy();

    // フッターの「閉じる」(HeroUI の dismiss ボタンも同名なので、表示テキストで絞る)
    const close = screen.getAllByRole("button").filter((b) => b.textContent === "閉じる");
    expect(close.length).toBe(1);
    expect(close[0].hasAttribute("disabled")).toBe(false);
  });

  /*
   * 一覧は戻ったあとに取り直し、カードへ同じデッキの新しいオブジェクトを渡す。
   * 入れ直しを参照の変化で行っていたので、入力の途中に取り直しが届くと、入力した名前が消えていた。
   */
  it("入力の途中に同じデッキの取り直しが届いても、入力した名前を残す", () => {
    const { rerender } = renderModal({ deck, isOpen: true });
    fireEvent.change(deckNameInput(), { target: { value: "入力中の名前" } });

    rerender(
      <UpdateDeckModal deck={{ ...deck }} setDeck={() => {}} isOpen onOpenChange={() => {}} />,
    );

    expect(deckNameInput().value).toBe("入力中の名前");
  });

  it("別のデッキに変わったら、そのデッキの名前を入れ直す", () => {
    const { rerender } = renderModal({ deck, isOpen: true });
    fireEvent.change(deckNameInput(), { target: { value: "入力中の名前" } });

    rerender(
      <UpdateDeckModal
        deck={{ ...deck, id: "01KZNTTDTF88D814T7GQHGYNTY", name: "別のデッキ" }}
        setDeck={() => {}}
        isOpen
        onOpenChange={() => {}}
      />,
    );

    expect(deckNameInput().value).toBe("別のデッキ");
  });

  // デッキ名が空のままでは更新させない(上流は name が空だと400を返す)
  it("デッキ名を空にすると更新ボタンを押せない", () => {
    renderModal({ deck, isOpen: true });

    fireEvent.change(deckNameInput(), { target: { value: "" } });

    expect(screen.getByRole("button", { name: "更新" }).hasAttribute("disabled")).toBe(
      true,
    );
  });
  /*
   * 更新の失敗で入力を消さない。以前は失敗時にもモーダルを閉じる処理を呼んでおり、
   * その後始末が入力を元の値へ戻していたので、デッキ名・アイコン・タグを入れ直すことになっていた。
   */
  describe("更新の結果", () => {
    const json = { "content-type": "application/json" };
    const updateButton = () => screen.getByRole("button", { name: "更新" });

    // PUT /api/decks/{id} だけ指定の応答を返し、ほか(アイコン・タグの一覧など)は空で返す
    const stubDeckPut = (respond: () => Response) => {
      const fetchMock = vi.fn(async (url: string, init?: RequestInit) =>
        String(url) === `/api/decks/${deck.id}` && init?.method === "PUT"
          ? respond()
          : new Response("[]", { headers: json }),
      );
      vi.stubGlobal("fetch", fetchMock);

      return () =>
        fetchMock.mock.calls.filter(
          ([url, init]) => String(url) === `/api/decks/${deck.id}` && init?.method === "PUT",
        ).length;
    };

    it("失敗しても閉じず、入力したデッキ名が残り、そのまま再送できる", async () => {
      const putCount = stubDeckPut(
        () => new Response(JSON.stringify({ message: "bad request" }), { status: 400, headers: json }),
      );
      const onOpenChange = vi.fn();
      const setDeck = vi.fn();
      render(<UpdateDeckModal deck={deck} setDeck={setDeck} isOpen onOpenChange={onOpenChange} />);

      fireEvent.change(deckNameInput(), { target: { value: "変更後のデッキ名" } });
      fireEvent.click(updateButton());

      await waitFor(() => expect(putCount()).toBe(1));
      await waitFor(() => expect(updateButton().hasAttribute("disabled")).toBe(false));

      expect(deckNameInput().value).toBe("変更後のデッキ名");
      expect(setDeck).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();

      expect(refreshRecordingNow).not.toHaveBeenCalled();

      fireEvent.click(updateButton());
      await waitFor(() => expect(putCount()).toBe(2));
    });

    it("成功したら反映して閉じる", async () => {
      const putCount = stubDeckPut(
        () => new Response(JSON.stringify({ ...deck, name: "変更後のデッキ名" }), { headers: json }),
      );
      const onOpenChange = vi.fn();
      const setDeck = vi.fn();
      render(<UpdateDeckModal deck={deck} setDeck={setDeck} isOpen onOpenChange={onOpenChange} />);

      fireEvent.change(deckNameInput(), { target: { value: "変更後のデッキ名" } });
      fireEvent.click(updateButton());

      await waitFor(() => expect(setDeck).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(onOpenChange).toHaveBeenCalled());
      expect(putCount()).toBe(1);
    });

    // 取り直さないと、画面下の「続きを記録」バーに変える前のデッキ名が残る
    it("成功したら、記録中の表示を取り直す", async () => {
      stubDeckPut(
        () => new Response(JSON.stringify({ ...deck, name: "変更後のデッキ名" }), { headers: json }),
      );
      const onOpenChange = vi.fn();
      render(<UpdateDeckModal deck={deck} setDeck={() => {}} isOpen onOpenChange={onOpenChange} />);

      fireEvent.change(deckNameInput(), { target: { value: "変更後のデッキ名" } });
      fireEvent.click(updateButton());

      await waitFor(() => expect(onOpenChange).toHaveBeenCalled());
      expect(refreshRecordingNow).toHaveBeenCalledTimes(1);
    });

    // バージョンのスプライトの変更を知らせる処理(deckCodeSpriteClient)も取り直すため
    it("最新バージョンのスプライトも変わったとき、取り直しは1回だけにする", async () => {
      const version = { id: "dc1", tags: [] };
      const before = {
        ...deck,
        latest_deck_code: { ...version, pokemon_sprites: [{ id: "0006", position: 1 }] },
      } as unknown as DeckGetByIdResponseType;
      stubDeckPut(
        () =>
          new Response(
            JSON.stringify({
              ...deck,
              name: "変更後のデッキ名",
              latest_deck_code: { ...version, pokemon_sprites: [{ id: "0009", position: 1 }] },
            }),
            { headers: json },
          ),
      );
      const onOpenChange = vi.fn();
      render(
        <UpdateDeckModal deck={before} setDeck={() => {}} isOpen onOpenChange={onOpenChange} />,
      );

      fireEvent.change(deckNameInput(), { target: { value: "変更後のデッキ名" } });
      fireEvent.click(updateButton());

      await waitFor(() => expect(onOpenChange).toHaveBeenCalled());
      expect(refreshRecordingNow).toHaveBeenCalledTimes(1);
    });

    // 更新は済んでいる。「失敗」と出すと、押し直して同じ更新をもう一度送ることになる
    it("更新は済んだのに応答が読めなかったときは、完了として閉じ、読み込み直すよう添える", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const putCount = stubDeckPut(() => new Response("<html>壊れた応答</html>", { headers: json }));
      const onOpenChange = vi.fn();
      render(<UpdateDeckModal deck={deck} setDeck={() => {}} isOpen onOpenChange={onOpenChange} />);

      fireEvent.change(deckNameInput(), { target: { value: "変更後のデッキ名" } });
      fireEvent.click(updateButton());

      await waitFor(() => expect(onOpenChange).toHaveBeenCalled());
      expect(putCount()).toBe(1);
      expect(toastTitles()).not.toContain("デッキ情報の更新に失敗");
      expect(toastTitles().filter((t) => t === "デッキ情報の更新が完了")).toHaveLength(1);
      const done = addToast.mock.calls.find(([props]) => props.title === "デッキ情報の更新が完了");
      expect(String(done?.[0].description)).toContain("読み込み直して");
    });
  });

  /*
   * デッキのタグと最新バージョンのタグは常に揃える。サーバはデッキを更新すると最新バージョンの
   * タグも同じものにして返す(usecase/deck_tag_sync.go)。表示中のバージョンにも当てる。
   */
  it("デッキのタグを変えたら、表示中の最新バージョンのタグも揃える", async () => {
    const json = { "content-type": "application/json" };
    const tag = { id: "t1", name: "大会用", color: "", text_color: "", preset_flg: false };
    const latest = { id: "v1", deck_id: deck.id, code: "gnLgHn-ZzZzZz-QQLLgg", tags: [], pokemon_sprites: [] };
    const deckWithLatest = { ...deck, latest_deck_code: latest } as unknown as DeckGetByIdResponseType;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) =>
        String(url) === `/api/decks/${deck.id}` && init?.method === "PUT"
          ? new Response(
              JSON.stringify({ ...deckWithLatest, tags: [tag], latest_deck_code: { ...latest, tags: [tag] } }),
              { headers: json },
            )
          : new Response("[]", { headers: json }),
      ),
    );
    const setDeckCode = vi.fn();
    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <UpdateDeckModal
          deck={deckWithLatest}
          setDeck={() => {}}
          setDeckCode={setDeckCode}
          isOpen
          onOpenChange={() => {}}
        />
      </SWRConfig>,
    );

    fireEvent.change(deckNameInput(), { target: { value: "変更後のデッキ名" } });
    fireEvent.click(screen.getByRole("button", { name: "更新" }));

    await waitFor(() => expect(setDeckCode).toHaveBeenCalledTimes(1));
    const update = setDeckCode.mock.calls[0][0] as (prev: unknown) => { tags: unknown };
    expect(update(latest).tags).toEqual([tag]);
  });
});
