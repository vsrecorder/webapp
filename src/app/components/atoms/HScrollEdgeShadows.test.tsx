// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import HScrollEdgeShadows from "@app/components/atoms/HScrollEdgeShadows";
import HScrollRow from "@app/components/atoms/HScrollRow";

const shadow = (container: HTMLElement, side: "left" | "right") =>
  container.querySelector(`[data-edge-shadow="${side}"]`) as HTMLElement | null;
const shown = (element: HTMLElement | null) =>
  !!element?.className.split(/\s+/).includes("opacity-100");

// jsdom は大きさを測れないので、スクロールする箱の幅を決め打ちで持たせる
function setSize(element: HTMLElement, { client, scroll }: { client: number; scroll: number }) {
  Object.defineProperty(element, "clientWidth", { configurable: true, value: client });
  Object.defineProperty(element, "scrollWidth", { configurable: true, value: scroll });
}

afterEach(cleanup);

describe("HScrollEdgeShadows", () => {
  it("隠れた中身がある側の影だけを見せる", () => {
    const { container, rerender } = render(<HScrollEdgeShadows left={false} right />);
    expect(shown(shadow(container, "left"))).toBe(false);
    expect(shown(shadow(container, "right"))).toBe(true);

    rerender(<HScrollEdgeShadows left right={false} />);
    expect(shown(shadow(container, "left"))).toBe(true);
    expect(shown(shadow(container, "right"))).toBe(false);
  });

  it("影は押せず、読み上げにも出さない", () => {
    const { container } = render(<HScrollEdgeShadows left right />);
    for (const side of ["left", "right"] as const) {
      expect(shadow(container, side)?.getAttribute("aria-hidden")).toBe("true");
      expect(shadow(container, side)?.className).toContain("pointer-events-none");
    }
  });

  it("角を丸めた箱に重ねるときは、外側の角を同じ丸みにする", () => {
    const { container } = render(<HScrollEdgeShadows left right rounded size="lg" />);
    expect(shadow(container, "left")?.className).toContain("rounded-l-lg");
    expect(shadow(container, "right")?.className).toContain("rounded-r-lg");
    expect(shadow(container, "left")?.className).toContain("w-10");
  });
});

describe("HScrollRow の端の影", () => {
  it("指定しなければ、影も包む要素も足さない", () => {
    const { container } = render(
      <HScrollRow className="row">
        <span>中身</span>
      </HScrollRow>,
    );
    expect(container.querySelector("[data-edge-shadow]")).toBeNull();
    expect(container.firstElementChild?.className).toContain("row");
  });

  it("横に送るのに合わせて、続きがある側にだけ影を出す", () => {
    const { container } = render(
      <HScrollRow edgeShadows wrapperClassName="wrap" className="row">
        <span>中身</span>
      </HScrollRow>,
    );
    const wrapper = container.firstElementChild as HTMLElement;
    const row = wrapper.querySelector(".row") as HTMLElement;
    // 影は、スクロールする箱の外(包む要素の中)に置く
    expect(wrapper.className).toContain("relative");
    expect(wrapper.className).toContain("wrap");
    expect(shadow(row, "left")).toBeNull();

    // はみ出していないうちは、どちらも出さない
    expect(shown(shadow(wrapper, "left"))).toBe(false);
    expect(shown(shadow(wrapper, "right"))).toBe(false);

    // 右にはみ出している(左端にいる)
    setSize(row, { client: 300, scroll: 500 });
    act(() => {
      fireEvent.scroll(row);
    });
    expect(shown(shadow(wrapper, "left"))).toBe(false);
    expect(shown(shadow(wrapper, "right"))).toBe(true);

    // 途中まで送ると両側
    row.scrollLeft = 100;
    act(() => {
      fireEvent.scroll(row);
    });
    expect(shown(shadow(wrapper, "left"))).toBe(true);
    expect(shown(shadow(wrapper, "right"))).toBe(true);

    // 右端まで送ると左だけ
    row.scrollLeft = 200;
    act(() => {
      fireEvent.scroll(row);
    });
    expect(shown(shadow(wrapper, "left"))).toBe(true);
    expect(shown(shadow(wrapper, "right"))).toBe(false);
  });
});
