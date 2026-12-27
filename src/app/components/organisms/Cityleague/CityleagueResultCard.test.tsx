// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import CityleagueResultCard from "@app/components/organisms/Cityleague/CityleagueResultCard";

import { DeckArchetypeType } from "@app/types/deck_archetype";

import { getSignUpPromptState, resetSignUpPromptForTest } from "@app/utils/signUpPrompt";

// 会員のときだけ「このデッキコードでデッキを登録」が出る。未ログインの確認ではここを書き換える
const session = vi.hoisted(() => ({ status: "authenticated" }));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: session.status }),
}));

const sendGAEvent = vi.hoisted(() => vi.fn());
vi.mock("@next/third-parties/google", () => ({ sendGAEvent }));

// 登録モーダルは createLazyModal 経由で import() される。ここでは受け取った初期値だけを見たいので、
// 本物(アイコン一覧の取得・デッキコードの外部確認を伴う)の代わりに props を記録する部品に差し替える
const createDeckModalProps = vi.fn();
vi.mock("@app/components/organisms/Deck/Modal/CreateDeckModal", () => ({
  default: (props: { isOpen: boolean }) => {
    createDeckModalProps(props);
    return props.isOpen ? <div data-testid="create-deck-modal" /> : null;
  },
}));

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () => new Response("[]", { headers: { "content-type": "application/json" } }),
    ),
  );
});

// 類似デッキのシートも createLazyModal 経由。ここでは渡すデッキコードと呼び名だけを見る
const similarDecksModalProps = vi.fn();
vi.mock("@app/components/organisms/Deck/Modal/DisplaySimilarDecksModal", () => ({
  default: (props: { isOpen: boolean }) => {
    similarDecksModalProps(props);
    return props.isOpen ? <div data-testid="similar-decks-modal" /> : null;
  },
}));

afterEach(() => {
  cleanup();
  session.status = "authenticated";
  sendGAEvent.mockClear();
  resetSignUpPromptForTest();
  similarDecksModalProps.mockClear();
  vi.unstubAllGlobals();
  createDeckModalProps.mockClear();
});

const DECK_CODE = "kfwFfb-NhLBlj-fdVkbF";

const result = {
  player_id: "0010864458",
  player_name: "たけこ",
  rank: 1,
  deck_code: DECK_CODE,
};

const archetype: DeckArchetypeType = {
  deckCode: DECK_CODE,
  archetypeName: "ドラパルトex",
  variantName: "バシャーモ型",
  label: "ドラパルトex バシャーモ型",
  sprites: ["0887", "0257"],
};

// カードをタップして詳細モーダルを開き、「このデッキコードでデッキを登録」を押す
async function openCreateDeckModal() {
  fireEvent.click(screen.getByText(`デッキコード ${DECK_CODE}`));

  const button = await screen.findByRole("button", { name: "このデッキコードでデッキを登録" });
  fireEvent.click(button);

  await waitFor(() => expect(screen.getByTestId("create-deck-modal")).toBeTruthy());
}

describe("CityleagueResultCard の詳細モーダル", () => {
  it("モーダルのデッキ情報は、カードの画像と同じ幅(パネルの内側まで)の列にまとめて中央に置く", async () => {
    // jsdom はレイアウトを持たないので、カードの画像枠のレイアウト上の幅を 346px に固定する。
    // 見た目の幅(getBoundingClientRect)は押下中の縮小を含むので、それとは違う値にしておき、
    // offsetWidth のほうで測っていることも確かめる
    const offsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => 346 });
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
      return { ...original.call(this), width: 346 * 0.98 } as DOMRect;
    };

    try {
      render(<CityleagueResultCard result={result} date={new Date()} deckArchetype={archetype} />);

      fireEvent.click(screen.getByText(`デッキコード ${DECK_CODE}`));

      const dialog = await screen.findByRole("dialog");
      const image = dialog.querySelector('img[src*="images/decks"]')!;
      // 画像を含むデッキ情報の列。デッキコード欄も同じ列に入る(画像だけ幅が違うと端が揃わない)
      const column = image.closest("div[style]") as HTMLElement;

      expect(column.style.width).toBe("346px");
      // パネルの余白を優先し、内側より広いときは内側いっぱいまでに縮める
      expect(column.className).toContain("max-w-full");
      expect(column.className).toContain("mx-auto");
      expect(column.textContent).toContain(DECK_CODE);

      // 「このデッキコードでデッキを登録」はトレーナー情報・デッキ情報のカードと同じ幅にする
      // (列の幅ではなく、フッターの左右余白を ModalBody の p-3 と揃える)
      const button = screen.getByRole("button", { name: "このデッキコードでデッキを登録" });
      expect(button.closest("footer")!.className).toContain("px-3");
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original;
      if (offsetWidth) Object.defineProperty(HTMLElement.prototype, "offsetWidth", offsetWidth);
    }
  });
});

describe("CityleagueResultCard の表示", () => {
  it("デッキ画像の代替テキストは、ページの他の箇所と同じ「主デッキ名(型名)」で呼ぶ", () => {
    // 以前は分類の表示名(「ドラパルトex バシャーモ型」)をそのまま使い、書き方だけ食い違っていた
    render(<CityleagueResultCard result={result} date={new Date()} deckArchetype={archetype} />);

    expect(
      screen.getByAltText(`優勝 たけこ選手のデッキ（ドラパルトex(バシャーモ型)） デッキコード ${DECK_CODE}`),
    ).toBeTruthy();
  });

  it("分類が無ければ代替テキストは主なポケモンで呼ぶ", () => {
    render(
      <CityleagueResultCard
        result={result}
        date={new Date()}
        deckSummary={{ mainPokemon: ["ドラパルトex", "ヨノワール"] } as never}
      />,
    );

    expect(
      screen.getByAltText(`優勝 たけこ選手のデッキ（ドラパルトex・ヨノワール） デッキコード ${DECK_CODE}`),
    ).toBeTruthy();
  });

  it("「主なポケモン」の行は出さない(デッキ分類の表示に置き換えた)", () => {
    render(
      <CityleagueResultCard
        result={result}
        date={new Date()}
        deckArchetype={archetype}
        deckSummary={{
          code: DECK_CODE,
          total: 60,
          mainPokemon: ["ドラパルトex", "バシャーモex"],
          aceSpec: null,
          groups: [],
        }}
      />,
    );

    expect(screen.queryByText(/主なポケモン/)).toBeNull();
    expect(screen.getByText(`デッキコード ${DECK_CODE}`)).toBeTruthy();
    // 画像の alt は分類の名前で呼ぶ(書き方はページの他の箇所と同じ「主デッキ名(型名)」)
    expect(screen.getByAltText(/ドラパルトex\(バシャーモ型\)/)).toBeTruthy();
  });

  it("分類の付く大会では、デッキコードの無い入賞にも unknown の 2 枠と「デッキコード未掲載」を出す", async () => {
    const { container } = render(
      <CityleagueResultCard
        result={{ ...result, deck_code: "" }}
        date={new Date()}
        withDeckArchetype
      />,
    );

    expect(screen.getByText("デッキコード未掲載")).toBeTruthy();
    const unknownSprites = [...container.querySelectorAll("img")].filter((img) =>
      img.getAttribute("src")?.endsWith("/unknown.png"),
    );
    expect(unknownSprites).toHaveLength(2);
    // 「デッキコードなし」は重複するので見えなくする(高さを揃えるため行は残す)
    expect(screen.getByText("デッキコードなし").className).toContain("invisible");

    // 詳細モーダルでも同じ形で出す
    fireEvent.click(screen.getByText("デッキコード未掲載"));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("デッキコード未掲載");
    const modalLine = [...dialog.querySelectorAll("span")].find(
      (el) => el.textContent === "デッキコードなし",
    )!;
    expect(modalLine.className).toContain("invisible");
  });

  it("分類の付かない大会では、デッキコードの無い入賞に種類の行を出さない", () => {
    render(<CityleagueResultCard result={{ ...result, deck_code: "" }} date={new Date()} />);

    expect(screen.queryByText("デッキコード未掲載")).toBeNull();
    expect(screen.getByText("デッキコードなし").className).not.toContain("invisible");
  });
});

describe("CityleagueResultCard のデッキ登録", () => {
  it("分類が付いていれば、主デッキ名(型名は含めない)とアイコンを入れた状態で登録モーダルを開く", async () => {
    render(<CityleagueResultCard result={result} date={new Date()} deckArchetype={archetype} />);

    await openCreateDeckModal();

    expect(createDeckModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        deck_code: DECK_CODE,
        initialName: "ドラパルトex",
        initialSprites: [
          { id: "0887", position: 1 },
          { id: "0257", position: 2 },
        ],
        isOpen: true,
      }),
    );
  });

  it("分類が無ければ名前もアイコンも空で開く(これまでどおり自分で入れる)", async () => {
    render(<CityleagueResultCard result={result} date={new Date()} />);

    await openCreateDeckModal();

    expect(createDeckModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ initialName: "", initialSprites: [], isOpen: true }),
    );
  });

  it("未分類は名前が無いので空で開き、カードには「デッキ名：不明」と出る", async () => {
    render(
      <CityleagueResultCard
        result={result}
        date={new Date()}
        deckArchetype={{ ...archetype, archetypeName: null, variantName: null, label: null, sprites: [] }}
      />,
    );

    expect(screen.getByText("デッキ名：不明")).toBeTruthy();

    await openCreateDeckModal();

    expect(createDeckModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ initialName: "", initialSprites: [] }),
    );
  });

  it("「類似している入賞デッキを見る」で、この入賞デッキのコードを「このデッキ」として比べるシートを開く", async () => {
    render(<CityleagueResultCard result={result} date={new Date()} deckArchetype={archetype} />);

    fireEvent.click(screen.getByText(`デッキコード ${DECK_CODE}`));
    fireEvent.click(await screen.findByRole("button", { name: "類似している入賞デッキを見る" }));

    await waitFor(() => expect(screen.getByTestId("similar-decks-modal")).toBeTruthy());
    expect(similarDecksModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ code: DECK_CODE, sourceLabel: "このデッキ", isOpen: true }),
    );
  });

  it("デッキコードの無い入賞には類似デッキのボタンを出さない", async () => {
    render(
      <CityleagueResultCard result={{ ...result, deck_code: "" }} date={new Date()} />,
    );

    fireEvent.click(screen.getByText("デッキコードなし"));
    await screen.findByRole("dialog");

    expect(screen.queryByRole("button", { name: "類似している入賞デッキを見る" })).toBeNull();
  });

  it("『30th CELEBRATION』より前の大会の入賞には類似デッキのボタンを出さない", async () => {
    render(
      <CityleagueResultCard
        result={result}
        date={new Date("2026-09-13T00:00:00+09:00")}
        deckArchetype={archetype}
      />,
    );

    fireEvent.click(screen.getByText(`デッキコード ${DECK_CODE}`));
    await screen.findByRole("button", { name: "このデッキコードでデッキを登録" });

    expect(screen.queryByRole("button", { name: "類似している入賞デッキを見る" })).toBeNull();
  });
});

describe("CityleagueResultCard の未ログインのとき", () => {
  it("詳細モーダルに登録の入口を出し、押すと新規登録のモーダルを開く(計測も送る)", async () => {
    session.status = "unauthenticated";
    render(<CityleagueResultCard result={result} date={new Date()} deckArchetype={archetype} />);

    fireEvent.click(screen.getByText(`デッキコード ${DECK_CODE}`));

    const button = await screen.findByRole("button", {
      name: "このデッキで対戦を記録する（無料）",
    });
    // 会員向けのボタンは出さない
    expect(screen.queryByRole("button", { name: "このデッキコードでデッキを登録" })).toBeNull();
    expect(getSignUpPromptState().isOpen).toBe(false);

    fireEvent.click(button);

    expect(getSignUpPromptState()).toEqual({ isOpen: true, source: "cityleague_deck_modal" });
    expect(sendGAEvent).toHaveBeenCalledWith("event", "signup_cta_click", {
      placement: "cityleague_deck_modal",
    });
  });

  it("デッキコードの無い入賞には登録の入口を出さない", async () => {
    session.status = "unauthenticated";
    render(<CityleagueResultCard result={{ ...result, deck_code: "" }} date={new Date()} />);

    fireEvent.click(screen.getByText("デッキコードなし"));

    await screen.findByText("デッキ情報");
    expect(screen.queryByRole("button", { name: "このデッキで対戦を記録する（無料）" })).toBeNull();
  });

  it("会員には登録の入口を出さない", async () => {
    render(<CityleagueResultCard result={result} date={new Date()} deckArchetype={archetype} />);

    fireEvent.click(screen.getByText(`デッキコード ${DECK_CODE}`));

    await screen.findByRole("button", { name: "このデッキコードでデッキを登録" });
    expect(screen.queryByRole("button", { name: "このデッキで対戦を記録する（無料）" })).toBeNull();
  });
});
