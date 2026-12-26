// @vitest-environment jsdom
import { useDisclosure } from "@heroui/react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import DeckListSortButton from "@app/components/organisms/Deck/Filter/DeckListSortButton";
import DeckListSortSheet from "@app/components/organisms/Deck/Filter/DeckListSortSheet";

import { DeckListSort } from "@app/utils/deckListPrefs";

/*
 * デッキ一覧の並び順のボタンとシート。
 *
 * - ボタンはいまの並び順を名前で出し、既定以外のときは色を付ける
 * - シートは3つから1つ選ぶ。選んだらその場で閉じて反映する(同じものを選んだら閉じるだけ)
 */

// シートを閉じ終えるのを待つ処理は、その場で進める
vi.mock("@app/utils/modalHistory", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/modalHistory")>()),
  navigateAfterModalClose: (navigate: () => void) => navigate(),
}));

afterEach(cleanup);

// ボタンとシートを、置き場(templates/Decks)と同じ形でつなぐ
function Harness({ initial = "", onChange }: { initial?: DeckListSort; onChange: (sort: DeckListSort) => void }) {
  const { isOpen, onOpen, onOpenChange, onClose } = useDisclosure();
  const [sort, setSort] = useState<DeckListSort>(initial);
  return (
    <>
      <DeckListSortButton sort={sort} onOpen={onOpen} />
      <DeckListSortSheet
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        onClose={onClose}
        sort={sort}
        onChange={(next) => {
          setSort(next);
          onChange(next);
        }}
      />
    </>
  );
}

const openSheet = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  return within(await screen.findByRole("dialog"));
};

describe("並び順のボタン", () => {
  it("いまの並び順を名前で出す。既定以外は色を付ける", () => {
    render(<DeckListSortButton sort="" onOpen={() => {}} />);
    const button = screen.getByRole("button", { name: "並び順(登録順)" });
    expect(button.textContent).toBe("登録順");
    expect(button.className).toContain("bg-default-100");

    cleanup();
    render(<DeckListSortButton sort="matches" onOpen={() => {}} />);
    const colored = screen.getByRole("button", { name: "並び順(対戦数順)" });
    expect(colored.className).toContain("bg-primary/10 text-primary");
  });

  it("幅 360px 未満では名前を隠してアイコンだけにする(名前は aria-label に残る)", () => {
    render(<DeckListSortButton sort="recent" onOpen={() => {}} />);
    const button = screen.getByRole("button", { name: "並び順(最近使った順)" });
    expect(within(button).getByText("最近使った順").className).toContain("max-[360px]:hidden");
  });

  it("絞り込みのボタンと同じ高さで、押せる範囲を下へ広げる", () => {
    render(<DeckListSortButton sort="" onOpen={() => {}} />);
    const button = screen.getByRole("button", { name: "並び順(登録順)" });
    expect(button.className).toContain("h-7");
    expect(button.className).toContain("after:top-full after:h-2");
  });
});

describe("並び順のシート", () => {
  it("3つの並びを出し、いまの並びに印を付ける", async () => {
    render(<Harness initial="recent" onChange={() => {}} />);
    const dialog = await openSheet("並び順(最近使った順)");

    const radios = dialog.getAllByRole("radio");
    expect(radios.map((radio) => radio.textContent)).toEqual([
      expect.stringContaining("登録が新しい順"),
      expect.stringContaining("最近使った順"),
      expect.stringContaining("対戦数が多い順"),
    ]);
    expect(radios.map((radio) => radio.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
    // お気に入りが先頭に出ることを断っておく
    expect(dialog.getByText(/お気に入りのデッキはどの並びでも先頭に出ます/)).toBeTruthy();
  });

  // 幅の狭い画面で「デ/ッキ」と語の途中で折れないよう、説明は文節ごとに分けて持っている
  it("説明は、文節に分けていても、ひと続きの文として読める。折れるのは文節の切れ目だけ", async () => {
    render(<Harness onChange={() => {}} />);
    const dialog = await openSheet("並び順(登録順)");

    const note = dialog.getByText(/あとから登録したデッキほど上に並びます/);
    expect(note.className).toContain("break-keep");
    expect(note.querySelectorAll("wbr")).toHaveLength(2);
    for (const radio of dialog.getAllByRole("radio")) {
      expect(radio.textContent).toMatch(/デッキほど上に並びます$/);
    }
  });

  it("選ぶと、その場で閉じて反映する", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const dialog = await openSheet("並び順(登録順)");

    fireEvent.click(dialog.getByRole("radio", { name: /対戦数が多い順/ }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("matches");
    expect(screen.getByRole("button", { name: "並び順(対戦数順)" })).toBeTruthy();
  });

  it("同じ並びを選んだら、閉じるだけで何もしない(一覧を作り直さない)", async () => {
    const onChange = vi.fn();
    render(<Harness initial="recent" onChange={onChange} />);
    const dialog = await openSheet("並び順(最近使った順)");

    fireEvent.click(dialog.getByRole("radio", { name: /最近使った順/ }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("既定へ戻せる", async () => {
    const onChange = vi.fn();
    render(<Harness initial="matches" onChange={onChange} />);
    const dialog = await openSheet("並び順(対戦数順)");

    fireEvent.click(dialog.getByRole("radio", { name: /登録が新しい順/ }));
    expect(onChange).toHaveBeenCalledWith("");
  });
});
