// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import StatsCounter from "@app/components/molecules/StatsCounter";

// 画面に入ったことを、テストから知らせる
let enterView: () => void = () => {};

beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        enterView = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    },
  );

  // フレーム(requestAnimationFrame)は偽の時計で 16ms ごとに進む
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// 途中の値(見た目だけ)を除いた、文字として持っている中身
const overlay = (root: HTMLElement) => root.querySelector<HTMLElement>("[data-count]");

describe("StatsCounter", () => {
  it("サーバが返す HTML の文字は本当の値で、数え始める前の 0 は文字として持たない", () => {
    const html = renderToString(<StatsCounter value={12345} />);
    const root = document.createElement("div");
    root.innerHTML = html;

    expect(root.textContent).toBe("12,345");
    // 見た目は 0(CSS の content で描く)。本当の値は透明にして幅だけ取る
    expect(overlay(root)?.dataset.count).toBe("0");
    expect(overlay(root)?.getAttribute("aria-hidden")).toBe("true");
    expect(root.querySelector(".opacity-0")?.textContent).toBe("12,345");
  });

  it("画面に入ると数え上げ、途中も文字は本当の値のまま。終わると重ねた値を外して見せる", () => {
    const { container } = render(<StatsCounter value={12345} duration={100} />);

    expect(overlay(container)?.dataset.count).toBe("0");

    act(() => enterView());
    // 1 フレーム目は時刻を覚えるだけ、2 フレーム目から進む
    act(() => void vi.advanceTimersByTime(40));

    const midway = Number(overlay(container)?.dataset.count?.replace(/,/g, ""));
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(12345);
    expect(container.textContent).toBe("12,345");

    act(() => void vi.advanceTimersByTime(500));

    expect(overlay(container)).toBeNull();
    expect(container.querySelector(".opacity-0")).toBeNull();
    expect(container.textContent).toBe("12,345");
  });

  it("0 件は数えるものが無いので、最初からそのまま見せる", () => {
    const { container } = render(<StatsCounter value={0} />);

    expect(overlay(container)).toBeNull();
    expect(container.querySelector(".opacity-0")).toBeNull();
    expect(container.textContent).toBe("0");
  });
});
