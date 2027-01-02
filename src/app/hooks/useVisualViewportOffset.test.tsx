// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useVisualViewportOffset } from "./useVisualViewportOffset";

/*
 * <html> の CSS 変数は全要素が継ぐので、書くたびにブラウザは全要素のスタイルを計算し直す。
 * 値が変わらないとき(とくにマウント直後の 0px)に書いていないことを確かめる。
 */

type FakeViewport = EventTarget & { offsetTop: number };

function installViewport(offsetTop: number): FakeViewport {
  const viewport = Object.assign(new EventTarget(), { offsetTop }) as FakeViewport;
  Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport });
  return viewport;
}

describe("useVisualViewportOffset", () => {
  const root = document.documentElement;
  let setProperty: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    root.style.removeProperty("--vv-offset-top");
    setProperty = vi.spyOn(root.style, "setProperty");
  });

  afterEach(() => {
    setProperty.mockRestore();
    Object.defineProperty(window, "visualViewport", { configurable: true, value: null });
  });

  it("押し上げが無いときは、マウントしても変数を書かない", () => {
    installViewport(0);

    renderHook(() => useVisualViewportOffset(true));

    expect(setProperty).not.toHaveBeenCalled();
    expect(root.style.getPropertyValue("--vv-offset-top")).toBe("");
  });

  it("マウント時点で押し上げられていれば、その量を書く", () => {
    installViewport(120.4);

    renderHook(() => useVisualViewportOffset(true));

    expect(root.style.getPropertyValue("--vv-offset-top")).toBe("120px");
  });

  it("量が変わったときだけ書き、同じ量の通知では書かない", () => {
    const viewport = installViewport(0);
    renderHook(() => useVisualViewportOffset(true));

    viewport.offsetTop = 80;
    viewport.dispatchEvent(new Event("scroll"));
    expect(root.style.getPropertyValue("--vv-offset-top")).toBe("80px");
    expect(setProperty).toHaveBeenCalledTimes(1);

    viewport.dispatchEvent(new Event("resize"));
    expect(setProperty).toHaveBeenCalledTimes(1);

    // 0 に戻ったら 0px を書く(未設定のままにすると 80px が残る)
    viewport.offsetTop = 0;
    viewport.dispatchEvent(new Event("scroll"));
    expect(root.style.getPropertyValue("--vv-offset-top")).toBe("0px");
    expect(setProperty).toHaveBeenCalledTimes(2);
  });

  it("外すときに変数を消す", () => {
    installViewport(50);
    const { unmount } = renderHook(() => useVisualViewportOffset(true));

    unmount();

    expect(root.style.getPropertyValue("--vv-offset-top")).toBe("");
  });

  it("無効のときは何もしない", () => {
    installViewport(50);

    renderHook(() => useVisualViewportOffset(false));

    expect(setProperty).not.toHaveBeenCalled();
  });
});
