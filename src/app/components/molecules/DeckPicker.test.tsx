// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import DeckPicker from "@app/components/molecules/DeckPicker";

import { SelectableDeckOption } from "@app/hooks/useSelectableDecks";

const DECKS: SelectableDeckOption[] = [
  { id: "01KDECK0000000000000000002", name: "サーナイトex", archived: false, sprites: [] },
];

// 画面の幅(lg 以上か)を決める
function stubWide(wide: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({ matches: wide && query.includes("1024px"), media: query })),
  );
}

function renderPicker(props: Partial<Parameters<typeof DeckPicker>[0]> = {}) {
  return render(
    <div>
      <DeckPicker
        value=""
        items={[{ value: "", label: "すべて" }]}
        options={DECKS}
        isLoading={false}
        onChange={vi.fn()}
        {...props}
      />
      <p>外側</p>
    </div>,
  );
}

const button = () => screen.getByRole("button", { name: /^使用デッキ: / });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("DeckPicker", () => {
  it("重ねて出すとき、広い画面では外側を押すと閉じ、Esc でも閉じる", () => {
    stubWide(true);
    renderPicker({ overlayOnWide: true });

    fireEvent.click(button());
    expect(screen.getByRole("listbox").className).toContain("lg:absolute");
    fireEvent.pointerDown(screen.getByText("外側"));
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.click(button());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("デッキ名は幅 0 から伸ばして省く(長い名前で、包むシートの幅を押し広げない)", () => {
    // jsdom は配置を計算しないので、幅を外へ伝えない作り(w-0 + flex-1)になっているかだけ見る。
    // truncate だけ・min-w-0 では、全文の幅が外へ伝わり、シートの左右の余白が消える(2026-12-13)
    stubWide(false);
    renderPicker({ value: DECKS[0].id });

    const labelOf = (el: HTMLElement, text: string) =>
      [...el.querySelectorAll("span")].find((span) => span.textContent === text)!;
    for (const cls of ["w-0", "flex-1", "truncate"]) {
      expect(labelOf(button(), DECKS[0].name).className.split(" ")).toContain(cls);
    }

    fireEvent.click(button());
    const listbox = screen.getByRole("listbox");
    for (const text of ["すべて", DECKS[0].name]) {
      for (const cls of ["w-0", "flex-1", "truncate"]) {
        expect(labelOf(listbox, text).className.split(" ")).toContain(cls);
      }
    }
  });

  it("一覧の中を押しても閉じない(候補のスクロールなど)", () => {
    stubWide(true);
    renderPicker({ overlayOnWide: true });

    fireEvent.click(button());
    fireEvent.pointerDown(screen.getByRole("listbox"));
    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("狭い画面では外側を押しても閉じない(スクロールの始まりのタッチで閉じないように)", () => {
    stubWide(false);
    renderPicker({ overlayOnWide: true });

    fireEvent.click(button());
    fireEvent.pointerDown(screen.getByText("外側"));
    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("重ねて出さない作り(記録一覧のシート)では、広い画面でも外側で閉じず、重ねない", () => {
    stubWide(true);
    renderPicker();

    fireEvent.click(button());
    expect(screen.getByRole("listbox").className).not.toContain("lg:absolute");
    fireEvent.pointerDown(screen.getByText("外側"));
    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("候補の取得に失敗したら知らせ、再読み込みできる", () => {
    const onRetry = vi.fn();
    renderPicker({ options: [], isError: true, onRetry });

    fireEvent.click(button());
    expect(screen.getByText("デッキの一覧を読み込めませんでした")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "再読み込み" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("読み込み終わって候補が無ければ、その旨を出す(読み込み中・失敗のときは出さない)", () => {
    renderPicker({ options: [], emptyLabel: "アーカイブ済みのデッキはありません" });
    fireEvent.click(button());
    expect(screen.getByText("アーカイブ済みのデッキはありません")).toBeTruthy();
    cleanup();

    renderPicker({ options: [], isLoading: true, emptyLabel: "空です" });
    fireEvent.click(button());
    expect(screen.queryByText("空です")).toBeNull();
    cleanup();

    renderPicker({ options: [], isError: true, emptyLabel: "空です" });
    fireEvent.click(button());
    expect(screen.queryByText("空です")).toBeNull();
  });

  describe("広い画面で段組みの下端を越えるなら上に開く", () => {
    // 境界(段組みの入れ物)の中に置き、欄と境界の下端の位置を決める
    function renderInBoundary(buttonBottom: number, boundaryBottom: number, wide = true) {
      stubWide(wide);
      const { container } = render(
        <div data-overlay-boundary>
          <DeckPicker
            value=""
            items={[{ value: "", label: "すべて" }]}
            options={DECKS}
            isLoading={false}
            onChange={vi.fn()}
            overlayOnWide
          />
        </div>,
      );
      const boundary = container.querySelector("[data-overlay-boundary]") as HTMLElement;
      const root = button().parentElement as HTMLElement;
      boundary.getBoundingClientRect = () => ({ bottom: boundaryBottom }) as DOMRect;
      root.getBoundingClientRect = () => ({ bottom: buttonBottom }) as DOMRect;
    }

    // 2行(すべて + 1デッキ)の一覧は 2*40+10 = 90px、間の 6px を足して 96px
    it("下に収まるなら下に開く", () => {
      renderInBoundary(500, 596);
      fireEvent.click(button());
      expect(screen.getByRole("listbox").className).toContain("lg:top-full");
      expect(screen.getByRole("listbox").className).not.toContain("lg:bottom-full");
    });

    it("下端を越えるなら上に開く", () => {
      renderInBoundary(500, 595);
      fireEvent.click(button());
      expect(screen.getByRole("listbox").className).toContain("lg:bottom-full");
    });

    it("狭い画面では上に開かない(その場に開く)", () => {
      renderInBoundary(500, 510, false);
      fireEvent.click(button());
      expect(screen.getByRole("listbox").className).not.toContain("lg:bottom-full");
    });
  });
});
