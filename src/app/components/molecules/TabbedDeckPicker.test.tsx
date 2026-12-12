// @vitest-environment jsdom
import { useState } from "react";

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import TabbedDeckPicker from "@app/components/molecules/TabbedDeckPicker";

import { SelectableDeckOption } from "@app/hooks/useSelectableDecks";

const DECKS: SelectableDeckOption[] = [
  { id: "01KDECK0000000000000000003", name: "タケルライコex", archived: false, sprites: [] },
  { id: "01KDECK0000000000000000002", name: "サーナイトex", archived: false, sprites: [{ id: "0282", position: 1 }] },
  { id: "01KDECK0000000000000000001", name: "ドラパルトex", archived: true, sprites: [] },
];

const ALL = "使用したすべてのデッキで集計";

function Harness({ initial = "", onChange }: { initial?: string; onChange: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <TabbedDeckPicker
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      decks={DECKS}
      isLoading={false}
      allLabel={ALL}
    />
  );
}

const button = () => screen.getByRole("button", { name: /^使用デッキ: / });
const optionNames = () =>
  within(screen.getByRole("listbox"))
    .getAllByRole("option")
    .map((option) => option.textContent);

afterEach(() => {
  cleanup();
});

describe("TabbedDeckPicker", () => {
  it("利用中のタブから始め、先頭はデッキで絞らない選択肢。タブで候補を分ける", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    expect(screen.getByRole("radio", { name: "利用中" }).getAttribute("aria-checked")).toBe("true");
    expect(button().textContent).toContain(ALL);
    fireEvent.click(button());
    expect(optionNames()).toEqual([ALL, "タケルライコex", "サーナイトex"]);

    fireEvent.click(screen.getByRole("radio", { name: "アーカイブ済み" }));
    expect(optionNames()).toEqual([ALL, "ドラパルトex"]);
    // タブを切り替えただけでは集計を変えない
    expect(onChange).not.toHaveBeenCalled();
  });

  it("候補と欄にスプライトを出す", () => {
    render(<Harness onChange={vi.fn()} />);

    fireEvent.click(button());
    expect(screen.getByRole("option", { name: /サーナイトex/ }).querySelectorAll("img").length).toBe(2);
    fireEvent.click(screen.getByRole("option", { name: /サーナイトex/ }));
    expect(button().textContent).toContain("サーナイトex");
    expect(button().querySelectorAll("img").length).toBe(2);
  });

  it("タブを切り替えても選んでいるデッキはそのまま、欄にも出し続ける", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    fireEvent.click(screen.getByRole("radio", { name: "アーカイブ済み" }));
    fireEvent.click(button());
    fireEvent.click(screen.getByRole("option", { name: /ドラパルトex/ }));
    expect(onChange).toHaveBeenLastCalledWith("01KDECK0000000000000000001");

    fireEvent.click(screen.getByRole("radio", { name: "利用中" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(button().textContent).toContain("ドラパルトex");
  });

  it("アーカイブ済みのデッキを選んでいれば、アーカイブ済みのタブで始める", () => {
    render(<Harness initial="01KDECK0000000000000000001" onChange={vi.fn()} />);

    expect(screen.getByRole("radio", { name: "アーカイブ済み" }).getAttribute("aria-checked")).toBe("true");
    expect(button().textContent).toContain("ドラパルトex");
  });

  it("見ている側にデッキが無ければ、その側の名前でその旨を出す", () => {
    render(
      <TabbedDeckPicker
        value=""
        onChange={vi.fn()}
        decks={DECKS.filter((deck) => !deck.archived)}
        isLoading={false}
        allLabel={ALL}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "アーカイブ済み" }));
    fireEvent.click(button());
    expect(within(screen.getByRole("listbox")).getByText("アーカイブ済みのデッキはありません")).toBeTruthy();
  });
});

