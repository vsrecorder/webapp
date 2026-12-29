// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import ListFilterChipRow from "@app/components/molecules/ListFilter/ListFilterChipRow";

/*
 * 絞り込みのバーの中身(記録一覧・デッキ一覧で共通)。
 *
 * - 「絞り込み」のすぐ右に、いまの条件に当たる件数を出す(分からなければ出さない)
 * - チップの × とボタンは、見た目を変えずに押せる範囲だけ広げる
 */

const CHIPS = [
  { key: "usage", label: "記録で使った" },
  { key: "q", label: "「ボム」" },
];

function show(props: Partial<React.ComponentProps<typeof ListFilterChipRow>> = {}) {
  const handlers = { onOpen: vi.fn(), onRemove: vi.fn(), onClearAll: vi.fn() };
  render(<ListFilterChipRow count={0} chips={[]} {...handlers} {...props} />);
  return handlers;
}

afterEach(cleanup);

describe("件数", () => {
  it("件数が分かっていれば「絞り込み」のすぐ右に出す(条件が無いときも総数として)", () => {
    show({ total: 12 });

    const status = screen.getByRole("status");
    expect(status.textContent).toBe("12件");
    // 絞り込みボタンの直後
    expect(status.previousElementSibling).toBe(screen.getByRole("button", { name: "絞り込み" }));
    expect(status.className).not.toContain("list-filter-count-stale");
  });

  it("0件も出す。桁の多い件数は区切る", () => {
    show({ total: 0 });
    expect(screen.getByRole("status").textContent).toBe("0件");

    cleanup();
    show({ total: 1234 });
    expect(screen.getByRole("status").textContent).toBe("1,234件");
  });

  it("分からなければ出さない(件数を返さない上流・まだ1度も読んでいない)", () => {
    show();
    expect(screen.queryByRole("status")).toBeNull();

    cleanup();
    show({ total: null, isTotalStale: true });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("読み込み直している間も、前の件数を残す(消すとチップが左右に動く)", () => {
    show({ total: 12, isTotalStale: true });

    const status = screen.getByRole("status");
    expect(status.textContent).toBe("12件");
    // 薄くするのは少し待ってから(globals.css)。すぐ薄くすると、短い読み込みのたびにちらつく
    expect(status.className).toContain("list-filter-count-stale");
    expect(status.className).not.toContain("opacity-");
  });

  it("桁が変わってもチップが動かないよう、3桁ぶんの幅を取る(読み込み中も同じ)", () => {
    for (const isTotalStale of [false, true]) {
      show({ total: 4, isTotalStale });
      expect(screen.getByRole("status").className).toContain("min-w-[calc(3ch+1em)]");
      cleanup();
    }
  });

  it("件数はチップより前に並ぶ", () => {
    show({ count: 2, chips: CHIPS, total: 3 });

    const status = screen.getByRole("status");
    const firstChip = screen.getByRole("button", { name: "記録で使ったの条件を外す" }).parentElement;
    expect(status.nextElementSibling).toBe(firstChip);
  });
});

describe("押せる範囲", () => {
  const remove = () => screen.getByRole("button", { name: "記録で使ったの条件を外す" });

  it("× は見た目 24px のまま、押せる範囲を左右と上へ広げる", () => {
    show({ count: 2, chips: CHIPS });

    expect(remove().className).toContain("h-6 w-6");
    for (const cls of ["relative", "before:absolute", "before:-left-3", "before:-right-1.5", "before:-top-0.5"]) {
      expect(remove().className).toContain(cls);
    }
  });

  it("列が下の余白を含むとき(hitBelow)だけ、下へも広げる", () => {
    show({ count: 2, chips: CHIPS, hitBelow: true });
    expect(remove().className).toContain("before:-bottom-2.5");
    for (const name of ["絞り込み(2件の条件)", "すべて解除"]) {
      expect(screen.getByRole("button", { name }).className).toContain("after:top-full after:h-2");
    }

    cleanup();
    // モーダルの中の行は、すぐ下に一覧のカードが来るので広げない(チップの下端まで)
    show({ count: 2, chips: CHIPS });
    expect(remove().className).toContain("before:-bottom-0.5");
    expect(remove().className).not.toContain("before:-bottom-2.5");
    for (const name of ["絞り込み(2件の条件)", "すべて解除"]) {
      expect(screen.getByRole("button", { name }).className).not.toContain("after:");
    }
  });

  it("押せる範囲を広げても、× はその条件だけを外し、名前を押しても外れない", () => {
    const { onRemove } = show({ count: 2, chips: CHIPS, hitBelow: true });

    fireEvent.click(screen.getByText("記録で使った"));
    expect(onRemove).not.toHaveBeenCalled();

    fireEvent.click(remove());
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(CHIPS[0]);
  });
});
