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
});
