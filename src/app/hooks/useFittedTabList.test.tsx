// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Tab, Tabs } from "@heroui/react";

import { useFittedTabList } from "@app/hooks/useFittedTabList";

/*
 * モーダルの中のタブの列。収まっている間は HeroUI 既定の overflow-x-scroll を打ち消し
 * (iOS で、その上から始めたスワイプが止められるため)、収まらない幅の端末では横に送れるよう既定に戻す。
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

afterEach(() => {
  cleanup();
});

function Probe() {
  const { tabListRef, tabListFitClass } = useFittedTabList();
  return (
    <Tabs ref={tabListRef} fullWidth classNames={{ tabList: `w-full ${tabListFitClass}` }}>
      <Tab key="a" title="すべて" />
      <Tab key="b" title="公式イベント" />
    </Tabs>
  );
}

describe("useFittedTabList", () => {
  it("タブが収まっている間は、列をスクロールの箱にしない", () => {
    widths = { scrollWidth: 300, clientWidth: 300 };
    render(<Probe />);

    const tabList = screen.getByRole("tablist");
    expect(tabList.className).toContain("overflow-x-visible");
    expect(tabList.className).not.toContain("overflow-x-scroll");
  });

  it("タブが収まらない幅では、横に送れるよう HeroUI 既定の横スクロールに戻す", () => {
    // 幅 320px の端末で、4つのタブの合計が列の幅を超えている
    widths = { scrollWidth: 364, clientWidth: 312 };
    render(<Probe />);

    const tabList = screen.getByRole("tablist");
    expect(tabList.className).toContain("overflow-x-scroll");
    expect(tabList.className).not.toContain("overflow-x-visible");
  });

  it("収まらない間は、縦をスクロールの箱にせず、列の上から始めた縦の動きを外へ渡す", () => {
    // overflow-x-scroll だけだと縦も auto に計算され、iOS ではタブの上から本文を縦に送れない
    widths = { scrollWidth: 364, clientWidth: 312 };
    render(<Probe />);

    const classes = screen.getByRole("tablist").className.split(/\s+/);
    expect(classes).toContain("overflow-y-hidden");
    expect(classes).toContain("overscroll-x-contain");
    expect(classes).toContain("overscroll-y-auto");
  });
});
