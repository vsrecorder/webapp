// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DeckListEmptyArchived,
  DeckListEmptyInUse,
} from "@app/components/organisms/Deck/DeckListEmpty";
import DeckListPageSkeleton from "@app/components/organisms/Deck/Skeleton/DeckListPageSkeleton";
import { DeckListViewProvider } from "@app/hooks/useDeckListView";
import { DECK_LIST_SHAPE_COOKIE } from "@app/utils/deckListPrefs";

vi.mock("@app/components/organisms/Deck/DeckViewToggleBar", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="bar">{children}</div>
  ),
}));
vi.mock("@app/components/atoms/Floating/FloatingButtonClearance", () => ({
  default: () => <div data-testid="clearance" />,
}));

afterEach(() => {
  cleanup();
  for (const name of [DECK_LIST_SHAPE_COOKIE, "decksSelectedTab", "deckListView"]) {
    document.cookie = `${name}=; path=/; max-age=0`;
  }
});

function show(
  shape: string | undefined,
  { view = "gallery", tab = "inuse" }: { view?: "gallery" | "list"; tab?: "inuse" | "archived" } = {},
) {
  // サーバが読む値とブラウザが読む値は、ふだんは同じ
  if (shape) document.cookie = `${DECK_LIST_SHAPE_COOKIE}=${shape}; path=/`;
  document.cookie = `decksSelectedTab=${tab}; path=/`;
  document.cookie = `deckListView=${view}; path=/`;
  const { container, queryByTestId } = render(
    <DeckListViewProvider initialView={view}>
      <DeckListPageSkeleton initialTab={tab} initialShape={shape} />
    </DeckListViewProvider>,
  );
  return {
    cards: [...(container.querySelector(".grid.w-full")?.children ?? [])],
    images: container.querySelectorAll(".aspect-2\\/1").length,
    bar: queryByTestId("bar") !== null,
    clearance: queryByTestId("clearance") !== null,
    container,
  };
}

// 骨格で読める文(箱の中と、棒の下に見えない形で敷いた文は除く)
function readableText(root: HTMLElement) {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[aria-hidden], .invisible").forEach((e) => e.remove());
  return copy.textContent;
}

describe("デッキ一覧の骨格", () => {
  it("覚えていなければ既定の枚数(ギャラリー2枚・リスト5枚)", () => {
    expect(show(undefined)).toMatchObject({ images: 2, bar: true, clearance: true });
    cleanup();
    expect(show(undefined, { view: "list" }).cards).toHaveLength(5);
  });

  it("前に開いたときの枚数と、デッキコードの有無に合わせる", () => {
    const gallery = show("101.-");
    expect(gallery.cards).toHaveLength(3);
    expect(gallery.images).toBe(2);
    cleanup();
    expect(show("1.01", { view: "list", tab: "archived" }).cards).toHaveLength(2);
  });

  it("サーバが読んだ値が古くても、ブラウザの値に合わせる", () => {
    document.cookie = `${DECK_LIST_SHAPE_COOKIE}=1.-; path=/`;
    const { container } = render(
      <DeckListViewProvider initialView="gallery">
        <DeckListPageSkeleton initialTab="inuse" initialShape="1111.-" />
      </DeckListViewProvider>,
    );
    expect(container.querySelector(".grid.w-full")?.children).toHaveLength(1);
  });

  it("サーバ描画の時点で、サーバが読んだ値の形になる", () => {
    const html = renderToString(
      <DeckListViewProvider initialView="gallery">
        <DeckListPageSkeleton initialTab="inuse" initialShape="110.-" />
      </DeckListViewProvider>,
    );
    expect(html.match(/aspect-2\/1/g)).toHaveLength(2);
  });

  it("デッキが1つも無い人には、バーを出さず案内の骨格を出す", () => {
    for (const shape of ["e.e", "e.-"]) {
      const { cards, bar, clearance, container } = show(shape);
      expect(cards).toHaveLength(0);
      expect(bar).toBe(false);
      expect(clearance).toBe(false);
      // 古い値で「0件」と読ませない。中のリンク・ボタンには触れない
      expect(readableText(container)).toBe("");
      container
        .querySelectorAll("a,button")
        .forEach((e) => expect(e.closest("[inert]")).not.toBeNull());
      cleanup();
    }
  });

  it("利用中が0件でもアーカイブ済みがあれば、バーを出す", () => {
    expect(show("e.+")).toMatchObject({ cards: [], bar: true });
    cleanup();
    expect(show("e.1")).toMatchObject({ cards: [], bar: true });
  });

  it("バーの2段目に、絞り込みのボタンの骨格を置く(実体と同じ高さにする)", () => {
    for (const shape of [undefined, "e.+"]) {
      const { container } = show(shape);
      const bar = container.querySelector("[data-testid=bar]");
      // 1段目(切替)と2段目(絞り込み)を、実体と同じ積み方で並べる
      const stack = bar?.firstElementChild;
      expect(stack?.className).toContain("flex-col gap-2");
      expect(stack?.children).toHaveLength(2);
      // 左に絞り込みのボタン、右端に並び順のボタン(既定は「登録順」)
      const row = stack?.children[1];
      expect(row?.className).toContain("justify-between");
      expect(Array.from(row?.children ?? []).map((child) => child.textContent)).toEqual(["絞り込み", "登録順"]);
      // 骨格の文字は読ませない
      expect(readableText(container)).not.toContain("絞り込み");
      expect(readableText(container)).not.toContain("登録順");
      cleanup();
    }
  });

  it("アーカイブ済みが0件なら、バーと0件の骨格を出す", () => {
    const { cards, bar, container } = show("1.e", { tab: "archived" });
    expect(cards).toHaveLength(0);
    expect(bar).toBe(true);
    expect(readableText(container)).toBe("");
  });
});

describe("0件の案内", () => {
  it("骨格と実体で同じ中身を敷く(高さをそろえるため)", () => {
    for (const Empty of [DeckListEmptyInUse, DeckListEmptyArchived]) {
      const real = render(<Empty />).container.textContent;
      cleanup();
      expect(render(<Empty skeleton />).container.textContent).toBe(real);
      cleanup();
    }
  });
});
