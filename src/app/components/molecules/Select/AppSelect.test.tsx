// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import AppSelect from "./AppSelect";

const OPTIONS = [
  { value: "a", label: "デッキA" },
  { value: "b", label: "デッキB" },
];

describe("AppSelect", () => {
  afterEach(cleanup);

  it("押すと候補が開き、選ぶと閉じて選択が伝わる", async () => {
    const onChange = vi.fn();
    const onMenuOpen = vi.fn();
    const onMenuClose = vi.fn();
    render(
      <AppSelect
        aria-label="デッキ"
        options={OPTIONS}
        onChange={onChange}
        onMenuOpen={onMenuOpen}
        onMenuClose={onMenuClose}
      />,
    );

    fireEvent.mouseDown(screen.getByRole("combobox"));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
    expect(onMenuOpen).toHaveBeenCalled();
    // 入力欄へのフォーカスは遅らせない(iOS のキーボードはタップの処理の中でしか開かない)
    expect(document.activeElement).toBe(screen.getByRole("combobox"));

    fireEvent.click(screen.getByText("デッキB"));
    expect(onChange.mock.calls[0][0]).toEqual(OPTIONS[1]);
    expect(onMenuClose).toHaveBeenCalled();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });

  it("文字を打つと候補が絞られ、閉じてもまた開ける", async () => {
    render(<AppSelect aria-label="デッキ" options={OPTIONS} />);
    const input = screen.getByRole("combobox");

    fireEvent.mouseDown(input);
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
    fireEvent.change(input, { target: { value: "デッキA" } });
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));

    fireEvent.keyDown(input, { key: "Escape", keyCode: 27 });
    await waitFor(() => expect(screen.queryAllByRole("option")).toHaveLength(0));

    fireEvent.keyDown(input, { key: "ArrowDown", keyCode: 40 });
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
  });

  it("呼び出し側が開閉を持つときは、それに従う", async () => {
    const { rerender } = render(<AppSelect aria-label="デッキ" options={OPTIONS} menuIsOpen={false} />);
    fireEvent.mouseDown(screen.getByRole("combobox"));
    expect(screen.queryAllByRole("option")).toHaveLength(0);

    rerender(<AppSelect aria-label="デッキ" options={OPTIONS} menuIsOpen />);
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
  });
});
