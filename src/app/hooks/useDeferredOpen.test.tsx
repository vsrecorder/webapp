// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useDeferredOpen, useDeferredOverlayOpen } from "@app/hooks/useDeferredOpen";

describe("useDeferredOpen", () => {
  it("開くときは、まず閉じたままの描画を挟んでから開く", () => {
    // 描画のたびに (渡した isOpen, 返した値) を控える
    const seen: [boolean, boolean][] = [];
    const { result, rerender } = renderHook(
      ({ isOpen }: { isOpen: boolean }) => {
        const value = useDeferredOpen(isOpen);
        seen.push([isOpen, value]);
        return value;
      },
      { initialProps: { isOpen: false } },
    );

    rerender({ isOpen: true });

    // 最後は開いている
    expect(result.current).toBe(true);
    // 開く更新の最初の描画は、まだ閉じている(この描画が画面に出てから、開いた姿を描く)
    const firstOpenRender = seen.find(([isOpen]) => isOpen);
    expect(firstOpenRender).toEqual([true, false]);
  });

  it("閉じるときは遅らせない", () => {
    const seen: [boolean, boolean][] = [];
    const { result, rerender } = renderHook(
      ({ isOpen }: { isOpen: boolean }) => {
        const value = useDeferredOpen(isOpen);
        seen.push([isOpen, value]);
        return value;
      },
      { initialProps: { isOpen: false } },
    );
    rerender({ isOpen: true });
    expect(result.current).toBe(true);

    seen.length = 0;
    rerender({ isOpen: false });

    expect(result.current).toBe(false);
    // isOpen が false の描画で、開いたままの値を返すことは一度も無い
    expect(seen.every(([, value]) => value === false)).toBe(true);
  });

  it("最初から開いているものは、最初の描画から開いている", () => {
    const { result } = renderHook(() => useDeferredOpen(true));

    expect(result.current).toBe(true);
  });
});

describe("useDeferredOverlayOpen", () => {
  it("呼び出し側が isOpen を持っているときは、その値に従う", () => {
    const { result, rerender } = renderHook(
      ({ isOpen }: { isOpen: boolean }) => useDeferredOverlayOpen(isOpen, undefined),
      { initialProps: { isOpen: false } },
    );
    expect(result.current[0]).toBe(false);

    // 預かっている側の値を変えても、渡された isOpen が優先される
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(false);

    rerender({ isOpen: true });
    expect(result.current[0]).toBe(true);

    rerender({ isOpen: false });
    expect(result.current[0]).toBe(false);
  });

  it("isOpen を渡されていないときは、開閉を預かる", () => {
    const { result } = renderHook(() => useDeferredOverlayOpen(undefined, undefined));
    expect(result.current[0]).toBe(false);

    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);

    act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);
  });

  it("defaultOpen を最初の開閉にする", () => {
    const { result } = renderHook(() => useDeferredOverlayOpen(undefined, true));

    expect(result.current[0]).toBe(true);
  });
});
