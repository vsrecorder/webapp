import { afterEach, describe, expect, it, vi } from "vitest";

import {
  closeSignUpPrompt,
  getServerSignUpPromptState,
  getSignUpPromptState,
  openSignUpPrompt,
  resetSignUpPromptForTest,
  subscribeSignUpPrompt,
} from "@app/utils/signUpPrompt";

afterEach(() => {
  resetSignUpPromptForTest();
});

describe("signUpPrompt", () => {
  it("初めは閉じていて、サーバ描画でも閉じている", () => {
    expect(getSignUpPromptState()).toEqual({ isOpen: false, source: null });
    expect(getServerSignUpPromptState()).toEqual({ isOpen: false, source: null });
  });

  it("開くと、どこから開いたかと一緒に知らせる", () => {
    const listener = vi.fn();
    subscribeSignUpPrompt(listener);

    openSignUpPrompt("cityleague_result_banner");

    expect(getSignUpPromptState()).toEqual({ isOpen: true, source: "cityleague_result_banner" });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("閉じても、どこから開いたかは残す(閉じる動きの間に説明が消えないように)", () => {
    openSignUpPrompt("cityleague_deck_modal");
    closeSignUpPrompt();

    expect(getSignUpPromptState()).toEqual({ isOpen: false, source: "cityleague_deck_modal" });
  });

  it("閉じているときに閉じても、知らせない(同じ状態のまま)", () => {
    const listener = vi.fn();
    subscribeSignUpPrompt(listener);
    const before = getSignUpPromptState();

    closeSignUpPrompt();

    expect(listener).not.toHaveBeenCalled();
    expect(getSignUpPromptState()).toBe(before);
  });

  it("購読をやめたあとは知らせない", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSignUpPrompt(listener);
    unsubscribe();

    openSignUpPrompt("cityleague_result_banner");

    expect(listener).not.toHaveBeenCalled();
  });

  it("購読より先に開いていても、あとから読んだ側は「開いている」を読める", () => {
    openSignUpPrompt("cityleague_result_banner");

    // ヘッダーのモーダルは動的 import で、案内のボタンより後に動き出すことがある
    expect(getSignUpPromptState().isOpen).toBe(true);
  });
});
