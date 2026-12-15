// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ScrollEdges, scrollEdgeFadeStyle, useScrollEdges } from "@app/hooks/useScrollEdges";

/*
 * スクロールできる枠の、まだ先がある側の判定と、その側だけをフェードさせる mask。
 */

afterEach(() => {
  cleanup();
});

// jsdom は大きさを計算しないので、枠の大きさとスクロール位置を手で与える
function setBox(el: HTMLElement, box: { clientHeight: number; scrollHeight: number; scrollTop: number }) {
  Object.defineProperty(el, "clientHeight", { configurable: true, value: box.clientHeight });
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: box.scrollHeight });
  el.scrollTop = box.scrollTop;
}

describe("useScrollEdges", () => {
  it("スクロールの位置に応じて、先がある側を返す", () => {
    let edges: ScrollEdges = { start: false, end: false };
    function Probe() {
      const [ref, value] = useScrollEdges<HTMLDivElement>("y");
      edges = value;
      return <div ref={ref} data-testid="box" />;
    }
    const { getByTestId } = render(<Probe />);
    const box = getByTestId("box");

    // 先頭: 下にだけ先がある
    act(() => {
      setBox(box, { clientHeight: 100, scrollHeight: 300, scrollTop: 0 });
      box.dispatchEvent(new Event("scroll"));
    });
    expect(edges).toEqual({ start: false, end: true });

    // 途中: 両側に先がある
    act(() => {
      box.scrollTop = 100;
      box.dispatchEvent(new Event("scroll"));
    });
    expect(edges).toEqual({ start: true, end: true });

    // 末尾(端数のずれは着いたとみなす): 上にだけ先がある
    act(() => {
      box.scrollTop = 199;
      box.dispatchEvent(new Event("scroll"));
    });
    expect(edges).toEqual({ start: true, end: false });

    // 中身が収まっている: どちらにも先は無い
    act(() => {
      setBox(box, { clientHeight: 300, scrollHeight: 300, scrollTop: 0 });
      box.dispatchEvent(new Event("scroll"));
    });
    expect(edges).toEqual({ start: false, end: false });
  });
});

describe("scrollEdgeFadeStyle", () => {
  it("先がある側だけをフェードさせる", () => {
    expect(scrollEdgeFadeStyle("y", { start: false, end: false })).toEqual({});
    expect(scrollEdgeFadeStyle("y", { start: false, end: true }, 40).maskImage).toBe(
      "linear-gradient(to bottom, #000 0, #000 calc(100% - 40px), transparent 100%)",
    );
    expect(scrollEdgeFadeStyle("x", { start: true, end: false }, 28).maskImage).toBe(
      "linear-gradient(to right, transparent 0, #000 28px, #000 100%)",
    );
  });
});
