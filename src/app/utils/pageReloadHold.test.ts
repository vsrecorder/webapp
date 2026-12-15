import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { holdPageReload, isPageReloadHeld, RELOAD_HOLD_MESSAGE_TYPE } from "@app/utils/pageReloadHold";

const isStandalonePWA = vi.hoisted(() => vi.fn(() => false));
vi.mock("@app/utils/platform", () => ({ isStandalonePWA }));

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

describe("pageReloadHold: Service Worker への知らせ", () => {
  const postMessage = vi.fn();
  const original = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");

  const stubServiceWorker = (ready: Promise<unknown>) => {
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { ready } });
  };

  // ready の then が回り切るのを待つ
  const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  beforeEach(() => {
    postMessage.mockClear();
    isStandalonePWA.mockReturnValue(false);
    stubServiceWorker(Promise.resolve({ active: { postMessage } }));
  });

  afterEach(() => {
    if (original) {
      Object.defineProperty(navigator, "serviceWorker", original);
    } else {
      Reflect.deleteProperty(navigator, "serviceWorker");
    }
  });

  it("置いたときと外したときに、それぞれ1回ずつ知らせる", async () => {
    const release = holdPageReload();
    await flush();
    expect(postMessage.mock.calls).toEqual([
      [{ type: RELOAD_HOLD_MESSAGE_TYPE, held: true, singleWindow: false }],
    ]);

    release();
    await flush();
    expect(postMessage.mock.calls).toEqual([
      [{ type: RELOAD_HOLD_MESSAGE_TYPE, held: true, singleWindow: false }],
      [{ type: RELOAD_HOLD_MESSAGE_TYPE, held: false, singleWindow: false }],
    ]);
  });

  it("複数が置いても、知らせるのは最初に置いたときと最後に外したときだけ", async () => {
    const releaseA = holdPageReload();
    const releaseB = holdPageReload();
    await flush();
    expect(postMessage).toHaveBeenCalledTimes(1);

    releaseA();
    releaseA();
    await flush();
    expect(postMessage).toHaveBeenCalledTimes(1);

    releaseB();
    await flush();
    expect(postMessage).toHaveBeenCalledTimes(2);
    expect(postMessage.mock.calls[1][0]).toMatchObject({ held: false });
  });

  it("ホーム画面のアプリとして開いているときは、ウィンドウが1つしか無いと知らせる", async () => {
    isStandalonePWA.mockReturnValue(true);

    const release = holdPageReload();
    await flush();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: RELOAD_HOLD_MESSAGE_TYPE,
      held: true,
      singleWindow: true,
    });

    release();
    await flush();
  });

  it("Service Worker が動いていなくても(active が無い・ready が失敗する)、目印は働く", async () => {
    stubServiceWorker(Promise.resolve({ active: null }));
    const releaseA = holdPageReload();
    expect(isPageReloadHeld()).toBe(true);
    releaseA();
    await flush();

    stubServiceWorker(Promise.reject(new Error("no service worker")));
    const releaseB = holdPageReload();
    expect(isPageReloadHeld()).toBe(true);
    releaseB();
    await flush();

    expect(isPageReloadHeld()).toBe(false);
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("Service Worker に対応していないブラウザでも、目印は働く", () => {
    Reflect.deleteProperty(navigator, "serviceWorker");

    const release = holdPageReload();
    expect(isPageReloadHeld()).toBe(true);
    release();
    expect(isPageReloadHeld()).toBe(false);
  });
});
