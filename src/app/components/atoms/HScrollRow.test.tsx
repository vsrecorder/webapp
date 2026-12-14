// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import HScrollRow from "@app/components/atoms/HScrollRow";
import { H_SCROLL_ROW, H_SCROLL_ROW_AXIS } from "@app/utils/hScrollRow";

/*
 * 横スクロールの列。はみ出していない間はスクロールの箱にしない(iOS のモーダルで、その上から始めた
 * スワイプが止められるため)。はみ出している間は横にだけ送れる箱にし、縦の動きは外へ渡す。
 */

// jsdom は寸法を持たないので、要素の幅を差し替える(テストファイルごとに環境が分かれるので、戻さない)
let widths = { scrollWidth: 0, clientWidth: 0 };
Object.defineProperty(Element.prototype, "scrollWidth", { configurable: true, get: () => widths.scrollWidth });
Object.defineProperty(Element.prototype, "clientWidth", { configurable: true, get: () => widths.clientWidth });

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

afterEach(cleanup);

function classesOf() {
  render(
    <HScrollRow className="flex gap-1">
      <span data-testid="chip">タグ</span>
    </HScrollRow>,
  );
  return screen.getByTestId("chip").parentElement!.className.split(/\s+/);
}

describe("HScrollRow", () => {
  it("はみ出していない間は、スクロールの箱にしない", () => {
    widths = { scrollWidth: 200, clientWidth: 200 };
    const classes = classesOf();
    expect(classes).toContain("overflow-x-visible");
    expect(classes).not.toContain("overflow-x-auto");
    expect(classes).not.toContain("overflow-y-hidden");
    expect(classes).toContain("gap-1");
  });

  it("はみ出している間は、横にだけ送れる箱にし、列の上から始めた縦の動きを外へ渡す", () => {
    widths = { scrollWidth: 480, clientWidth: 320 };
    const classes = classesOf();
    // overflow-x-auto だけだと縦も auto に計算され、iOS では列の上からモーダルの本文を縦に送れない
    expect(classes).toContain("overflow-x-auto");
    expect(classes).toContain("overflow-y-hidden");
    expect(classes).toContain("overscroll-x-contain");
    expect(classes).toContain("overscroll-y-auto");
    expect(classes).not.toContain("overflow-x-visible");
  });
});

describe("横スクロールの列のクラス", () => {
  it("タブの列に足すぶんは、横スクロールの列のクラスから overflow-x-auto を除いたもの", () => {
    expect(`overflow-x-auto ${H_SCROLL_ROW_AXIS}`).toBe(H_SCROLL_ROW);
  });
});
