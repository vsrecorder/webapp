// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { watchThemeChange } from "@app/utils/themeTransitionGuard";

// MutationObserver の通知(マイクロタスク)を流す
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const guardStyles = () =>
  [...document.head.querySelectorAll("style")].filter((s) => s.textContent?.includes("transition:none"));

describe("watchThemeChange", () => {
  let frames: FrameRequestCallback[];
  let stop: () => void;

  const runFrame = () => {
    const queued = frames;
    frames = [];
    for (const callback of queued) callback(0);
  };

  beforeEach(() => {
    frames = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => frames.push(callback));
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {
      frames = [];
    });
    document.documentElement.className = "light";
    stop = watchThemeChange();
  });

  afterEach(() => {
    stop();
    vi.restoreAllMocks();
    document.documentElement.className = "";
  });

  it("同じテーマを付け直すだけなら、何も差し込まない(next-themes のマウント時の動き)", async () => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add("light");
    await flush();

    expect(guardStyles()).toHaveLength(0);
  });

  it("テーマと関係ない class の変更では、何も差し込まない", async () => {
    document.documentElement.classList.add("some-flag");
    await flush();

    expect(guardStyles()).toHaveLength(0);
  });

  it("ライトからダークへ変わったら、止める用の style を差し込み、描かれたあとに外す", async () => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add("dark");
    await flush();
    expect(guardStyles()).toHaveLength(1);

    // 1 フレーム目ではまだ外さない(新しい色で描かれるのを待つ)
    runFrame();
    expect(guardStyles()).toHaveLength(1);

    runFrame();
    expect(guardStyles()).toHaveLength(0);
  });

  it("外れる前にもう一度切り替わっても、style は 1 つだけで、最後の切り替えから数え直す", async () => {
    const root = document.documentElement;
    root.classList.replace("light", "dark");
    await flush();
    runFrame();

    root.classList.replace("dark", "light");
    await flush();
    expect(guardStyles()).toHaveLength(1);

    runFrame();
    expect(guardStyles()).toHaveLength(1);
    runFrame();
    expect(guardStyles()).toHaveLength(0);
  });

  it("後始末で、見張りをやめて style も外す", async () => {
    const root = document.documentElement;
    root.classList.replace("light", "dark");
    await flush();
    expect(guardStyles()).toHaveLength(1);

    stop();
    expect(guardStyles()).toHaveLength(0);

    root.classList.replace("dark", "light");
    await flush();
    expect(guardStyles()).toHaveLength(0);
  });
});
