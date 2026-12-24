// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuickRecordDetailAccordion } from "@app/components/organisms/Record/QuickRecordParts";
import TagSelectorAccordion from "@app/components/organisms/Tag/TagSelectorAccordion";

// jsdom は ResizeObserver を持たない。タグの候補行が溢れ判定に使う
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => [] })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// fireEvent.click はフォーカスを動かさない。ボタンを押してもフォーカスが付かない
// Safari と同じ状態で開くことになる。
const openWithoutFocus = async (name: RegExp) => {
  expect(document.activeElement).toBe(document.body);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};

// 見出しへフォーカスを移す処理は次の描画を待ってから走ることがあるので、済むまで待つ。
const focusAndSettle = (el: HTMLElement) =>
  act(async () => {
    el.focus();
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

describe("アコーディオンを開いたあと、中の入力欄へ最初に入れたフォーカスが見出しに奪われない", () => {
  it("クイック記録の「詳細を追加」", async () => {
    render(
      <QuickRecordDetailAccordion>
        <textarea aria-label="メモ" />
      </QuickRecordDetailAccordion>,
    );
    await openWithoutFocus(/詳細を追加/);

    const memo = screen.getByRole("textbox", { name: "メモ" });
    await focusAndSettle(memo);

    expect(document.activeElement).toBe(memo);
  });

  it("「タグを付ける」", async () => {
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <TagSelectorAccordion selectedTagIds={[]} onChange={() => {}} />
      </SWRConfig>,
    );
    await openWithoutFocus(/タグを付ける/);

    const input = await screen.findByPlaceholderText(/タグ名を入力/);
    await focusAndSettle(input);

    expect(document.activeElement).toBe(input);
  });
});
