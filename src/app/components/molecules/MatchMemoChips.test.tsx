// @vitest-environment jsdom
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SWRConfig } from "swr";

vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));

import { sendGAEvent } from "@next/third-parties/google";

import MatchMemoChips from "./MatchMemoChips";

function renderChips(memo: string, onMemoChange = vi.fn(), textarea?: HTMLTextAreaElement) {
  const ref = createRef<HTMLTextAreaElement | null>();
  (ref as { current: HTMLTextAreaElement | null }).current = textarea ?? null;
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <MatchMemoChips memo={memo} onMemoChange={onMemoChange} textareaRef={ref} place="create" />
    </SWRConfig>,
  );
  return onMemoChange;
}

describe("MatchMemoChips", () => {
  beforeEach(() => {
    // ヒント(MatchMemoHint)の取得は、ここでは「分からない」にしておく
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => null }) as Response));
    // カーソルを置く処理は次の描画を待つので、すぐ呼ぶ
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.mocked(sendGAEvent).mockClear();
  });

  it("原因の語の行と、行の型の行の2行に分けて並べる", () => {
    renderChips("");

    const group = screen.getByRole("group", { name: "メモに入れる語" });
    const rows = [...group.children].map((row) => [...row.children].map((b) => b.textContent));
    expect(rows).toEqual([
      ["事故", "プレミ", "サイド落ち", "種切れ", "時間切れ"],
      ["自分の動き", "相手の動き", "次に試すこと"],
    ]);
    // 行を足すボタン(2行目)にだけ「＋」の印を付ける
    const [causeRow, lineRow] = [...group.children];
    expect([...causeRow.children].map((b) => b.querySelector("svg") !== null)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect([...lineRow.children].map((b) => b.querySelector("svg") !== null)).toEqual([true, true, true]);
  });

  it("入っている原因の語だけ押された状態にする", () => {
    renderChips("事故／サイド落ち\n自分の動き：プレミした");

    expect(screen.getByRole("button", { name: "事故" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "サイド落ち" }).getAttribute("aria-pressed")).toBe("true");
    // 行の型の行の中の語は数えない
    expect(screen.getByRole("button", { name: "プレミ" }).getAttribute("aria-pressed")).toBe("false");
    // 選択中は塗りつぶしで示し、印を足さない(選ぶたびに行が広がらない)
    expect(screen.getByRole("button", { name: "事故" }).className).toContain("bg-primary");
    expect(screen.getByRole("button", { name: "事故" }).querySelector("svg")).toBeNull();
    expect(screen.getByRole("button", { name: "プレミ" }).className).not.toContain("bg-primary");
    // 行の型のボタンは押された状態を持たない
    expect(screen.getByRole("button", { name: "自分の動き" }).getAttribute("aria-pressed")).toBeNull();
  });

  it("原因の語を押すと足し、もう一度押すと外す", () => {
    const onChange = renderChips("事故");

    fireEvent.click(screen.getByRole("button", { name: "プレミ" }));
    expect(onChange).toHaveBeenLastCalledWith("事故／プレミ");

    fireEvent.click(screen.getByRole("button", { name: "事故" }));
    expect(onChange).toHaveBeenLastCalledWith("");
    expect(sendGAEvent).toHaveBeenLastCalledWith("event", "match_memo_chip_click", {
      chip: "事故",
      action: "remove",
      place: "create",
    });
  });

  it("「自分の動き」を押すと、相手・次の行より上に行を足し、その行の末尾にカーソルを置く", () => {
    const textarea = document.createElement("textarea");
    document.body.appendChild(textarea);
    const memo = "事故\n次に試すこと：ボス温存";
    textarea.value = "事故\n自分の動き：\n次に試すこと：ボス温存";
    const onChange = renderChips(memo, vi.fn(), textarea);

    fireEvent.click(screen.getByRole("button", { name: "自分の動き" }));

    expect(onChange).toHaveBeenLastCalledWith("事故\n自分の動き：\n次に試すこと：ボス温存");
    expect(document.activeElement).toBe(textarea);
    expect(textarea.selectionStart).toBe("事故\n自分の動き：".length);
    expect(sendGAEvent).toHaveBeenLastCalledWith("event", "match_memo_chip_click", {
      chip: "自分の動き：",
      action: "line",
      place: "create",
    });
    textarea.remove();
  });
});
