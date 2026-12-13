// @vitest-environment jsdom
import { useRef } from "react";

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import HScrollRow from "@app/components/atoms/HScrollRow";

import { useHorizontalOverflow } from "@app/hooks/useHorizontalOverflow";

/*
 * 中身が横へはみ出しているかの判定。
 *
 * はみ出していない間に overflow の指定を残すと、iOS のモーダルの中でその上から始めたスワイプが
 * 止められる。はみ出しているのに外すと、横に送れなくなる。どちらの向きも確かめる
 */

// jsdom は寸法を持たないので、要素の幅を差し替える(テストファイルごとに環境が分かれるので、戻さない)
let widths = { scrollWidth: 0, clientWidth: 0 };
Object.defineProperty(Element.prototype, "scrollWidth", { configurable: true, get: () => widths.scrollWidth });
Object.defineProperty(Element.prototype, "clientWidth", { configurable: true, get: () => widths.clientWidth });

// 大きさの変化の通知を手で起こせる ResizeObserver
let resizeCallbacks: (() => void)[] = [];
globalThis.ResizeObserver = class {
  private callback: () => void;
  constructor(callback: () => void) {
    this.callback = callback;
  }
  observe() {
    resizeCallbacks.push(this.callback);
  }
  unobserve() {}
  disconnect() {
    resizeCallbacks = resizeCallbacks.filter((callback) => callback !== this.callback);
  }
} as unknown as typeof ResizeObserver;

afterEach(() => {
  cleanup();
  widths = { scrollWidth: 0, clientWidth: 0 };
  resizeCallbacks = [];
});

function Probe() {
  const ref = useRef<HTMLDivElement>(null);
  const isOverflowing = useHorizontalOverflow(ref);
  return <div ref={ref} data-testid="row" data-overflowing={String(isOverflowing)} />;
}

describe("useHorizontalOverflow", () => {
  it("中身が幅を超えていれば true、収まっていれば false", () => {
    widths = { scrollWidth: 500, clientWidth: 300 };
    render(<Probe />);
    expect(screen.getByTestId("row").dataset.overflowing).toBe("true");
    cleanup();

    widths = { scrollWidth: 300, clientWidth: 300 };
    render(<Probe />);
    expect(screen.getByTestId("row").dataset.overflowing).toBe("false");
  });

  it("幅が変わったら測り直す(画面の回転・モーダルの幅の変化)", () => {
    widths = { scrollWidth: 300, clientWidth: 300 };
    render(<Probe />);
    expect(screen.getByTestId("row").dataset.overflowing).toBe("false");

    widths = { scrollWidth: 300, clientWidth: 200 };
    act(() => resizeCallbacks.forEach((callback) => callback()));
    expect(screen.getByTestId("row").dataset.overflowing).toBe("true");
  });

  it("中身が変わったら、描画のたびに測り直す", () => {
    widths = { scrollWidth: 300, clientWidth: 300 };
    const { rerender } = render(<Probe />);
    expect(screen.getByTestId("row").dataset.overflowing).toBe("false");

    widths = { scrollWidth: 420, clientWidth: 300 };
    rerender(<Probe />);
    expect(screen.getByTestId("row").dataset.overflowing).toBe("true");
  });
});

describe("HScrollRow", () => {
  it("はみ出しているときだけ横スクロールにする", () => {
    widths = { scrollWidth: 500, clientWidth: 300 };
    render(<HScrollRow className="flex">中身</HScrollRow>);
    expect(screen.getByText("中身").className).toContain("overflow-x-auto");
    cleanup();

    widths = { scrollWidth: 300, clientWidth: 300 };
    render(<HScrollRow className="flex">中身</HScrollRow>);
    expect(screen.getByText("中身").className).toContain("overflow-x-visible");
    expect(screen.getByText("中身").className).not.toContain("overflow-x-auto");
  });
});
