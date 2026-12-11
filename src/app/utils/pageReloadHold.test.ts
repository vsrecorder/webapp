import { describe, expect, it } from "vitest";

import { holdPageReload, isPageReloadHeld } from "@app/utils/pageReloadHold";

describe("pageReloadHold", () => {
  it("置いている間だけ、見送るべきと答える", () => {
    expect(isPageReloadHeld()).toBe(false);

    const release = holdPageReload();
    expect(isPageReloadHeld()).toBe(true);

    release();
    expect(isPageReloadHeld()).toBe(false);
  });

  it("複数が置いたら、全部が外すまで続く。同じものを2回外しても、ほかの分は外れない", () => {
    const releaseA = holdPageReload();
    const releaseB = holdPageReload();

    releaseA();
    releaseA();
    expect(isPageReloadHeld()).toBe(true);

    releaseB();
    expect(isPageReloadHeld()).toBe(false);
  });
});
