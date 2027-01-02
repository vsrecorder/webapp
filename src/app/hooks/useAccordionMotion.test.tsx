// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { Accordion, AccordionItem } from "@heroui/react";
import type { MotionValue } from "framer-motion";

import { useAccordionMotion } from "@app/hooks/useAccordionMotion";

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

// 枠(section)の高さの実測値。jsdom は配置を計算しないので決め打ちにする
function stubHeight(px: number) {
  const original = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
    const style = original(el, pseudo);
    if (el.tagName !== "SECTION") return style;
    return new Proxy(style, {
      get: (target, key) => (key === "height" ? `${px}px` : Reflect.get(target, key, target)),
    });
  });
}

function setup(initial: number | string) {
  const { result, rerender } = renderHook(() => useAccordionMotion());
  const props = result.current as typeof result.current & {
    ref: { current: HTMLElement | null };
  };
  props.ref.current = document.createElement("section");
  const height = props.style?.height as MotionValue<number | string>;
  height.set(initial);
  return { props, height, result, rerender };
}

describe("useAccordionMotion", () => {
  it("閉じ始めに、枠の高さを auto から実際の px へ置き換える", () => {
    stubHeight(191.5);
    const { props, height } = setup("auto");

    props.onAnimationStart?.("exit");

    expect(height.get()).toBe(191.5);
  });

  it("開き始めと、開いている途中で閉じたときは、高さに触らない", () => {
    stubHeight(191.5);
    const opening = setup("auto");
    opening.props.onAnimationStart?.("enter");
    expect(opening.height.get()).toBe("auto");

    const halfway = setup(80);
    halfway.props.onAnimationStart?.("exit");
    expect(halfway.height.get()).toBe(80);
  });

  it("描き直しても同じものを返す(変わるとアコーディオンの中身が描き直される)", () => {
    const { result, rerender } = setup(0);
    const before = result.current;
    rerender();
    expect(result.current).toBe(before);
  });

  /*
   * 閉じ始めに高さ 0 が一瞬でも書かれると、モーダルの中のスクロール位置が先頭へ飛ぶ。
   * framer-motion や HeroUI の更新で渡し方が効かなくなったときに気づけるよう、実物で確かめる。
   */
  it("閉じるとき、枠の高さを 0 に落としてから測り直さない", async () => {
    stubHeight(200);
    function Sample() {
      const motionProps = useAccordionMotion();
      return (
        <Accordion defaultSelectedKeys={["a"]}>
          <AccordionItem key="a" title="見出し" keepContentMounted motionProps={motionProps}>
            中身
          </AccordionItem>
        </Accordion>
      );
    }
    const { container } = render(<Sample />);
    const section = container.querySelector("section")!;
    await vi.waitFor(() => expect(section.style.height).toBe("auto"), 2000);

    const heights: string[] = [];
    const observer = new MutationObserver((records) => {
      // 書き換えられる前の値を順に拾う(1コマの中で戻された値も残る)
      for (const r of records) heights.push(/(?:^|;)\s*height:\s*([^;]+)/.exec(r.oldValue ?? "")?.[1] ?? "");
    });
    observer.observe(section, {
      attributes: true,
      attributeFilter: ["style"],
      attributeOldValue: true,
    });

    await act(async () => screen.getByRole("button", { name: "見出し" }).click());
    await vi.waitFor(() => expect(section.style.height).toBe("0px"), 2000);
    observer.disconnect();

    const px = heights.filter((h) => h.endsWith("px")).map(parseFloat);
    expect(px[0]).toBeGreaterThan(100);
    // 減っていくだけで、途中で 0 から戻らない
    expect(px).toEqual([...px].sort((a, b) => b - a));
  });
});
