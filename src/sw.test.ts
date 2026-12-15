import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * public/sw.js(Service Worker)のうち、通知のタップと「読み込み直されると困る画面」の扱いを確かめる。
 *
 * sw.js はビルドを通らない素の JavaScript なので、ファイルを読んで、Service Worker の代わりの
 * self と caches を渡して実行する。
 */

const SOURCE = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
const ORIGIN = "https://vsrecorder.test";

type Listener = (event: Record<string, unknown>) => void;

type FakeClient = {
  id: string;
  url: string;
  focused: boolean;
  visibilityState: "visible" | "hidden";
  navigate: ReturnType<typeof vi.fn>;
  focus: ReturnType<typeof vi.fn>;
  postMessage: ReturnType<typeof vi.fn>;
};

function fakeClient(id: string, visible = true): FakeClient {
  const client: FakeClient = {
    id,
    url: `${ORIGIN}/users`,
    focused: visible,
    visibilityState: visible ? "visible" : "hidden",
    navigate: vi.fn(async () => client),
    focus: vi.fn(async () => client),
    postMessage: vi.fn(),
  };
  return client;
}

// Cache Storage の代わり(鍵は URL、値は Response)
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  let broken = false;

  return {
    stores,
    breakDown: () => {
      broken = true;
    },
    open: async (name: string) => {
      if (broken) throw new Error("cache storage is unavailable");

      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);

      return {
        put: async (request: Request, response: Response) => {
          store.set(request.url, response);
        },
        delete: async (request: Request) => store.delete(request.url),
        match: async (request: Request) => store.get(request.url)?.clone(),
        keys: async () => [...store.keys()].map((url) => new Request(url)),
      };
    },
  };
}

function loadServiceWorker() {
  const listeners = new Map<string, Listener>();
  const windows: FakeClient[] = [];
  const openWindow = vi.fn(async () => null);
  const caches = fakeCaches();

  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    skipWaiting: vi.fn(),
    clients: {
      claim: vi.fn(),
      matchAll: vi.fn(async () => windows),
      openWindow,
    },
    registration: {},
  };

  new Function("self", "caches", SOURCE)(self, caches);

  // event.waitUntil に渡された処理が終わるまで待つ
  const dispatch = async (type: string, event: Record<string, unknown>) => {
    const pending: Promise<unknown>[] = [];
    listeners.get(type)?.({ ...event, waitUntil: (promise: Promise<unknown>) => pending.push(promise) });
    await Promise.all(pending);
  };

  return {
    windows,
    openWindow,
    caches,
    hold: (client: FakeClient, singleWindow = false) =>
      dispatch("message", {
        source: client,
        data: { type: "vsrec:reload-hold", held: true, singleWindow },
      }),
    release: (client: FakeClient) =>
      dispatch("message", { source: client, data: { type: "vsrec:reload-hold", held: false } }),
    message: (event: Record<string, unknown>) => dispatch("message", event),
    tap: (data: Record<string, unknown> = { url: "/notifications/1", deliveryId: "d1" }) =>
      dispatch("notificationclick", { notification: { close: vi.fn(), data } }),
  };
}

const TARGET = `${ORIGIN}/notifications/1?pd=d1`;

describe("sw.js: 通知のタップ", () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it("見えているウィンドウがあれば、そこをリンク先へ移す", async () => {
    const sw = loadServiceWorker();
    const client = fakeClient("a");
    sw.windows.push(client);

    await sw.tap();

    expect(client.navigate).toHaveBeenCalledWith(TARGET);
    expect(client.focus).toHaveBeenCalled();
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it("見えているウィンドウが無ければ、新しく開く", async () => {
    const sw = loadServiceWorker();
    const hidden = fakeClient("a", false);
    sw.windows.push(hidden);

    await sw.tap();

    expect(hidden.navigate).not.toHaveBeenCalled();
    expect(sw.openWindow).toHaveBeenCalledWith(TARGET);
  });

  it("外部サイトの URL は開かず、トップへ倒す", async () => {
    const sw = loadServiceWorker();

    await sw.tap({ url: "https://evil.example/x", deliveryId: "" });

    expect(sw.openWindow).toHaveBeenCalledWith(`${ORIGIN}/`);
  });

  it("navigate が失敗しても、新しく開く", async () => {
    const sw = loadServiceWorker();
    const client = fakeClient("a");
    client.navigate.mockRejectedValue(new Error("not controlled"));
    sw.windows.push(client);

    await sw.tap();

    expect(sw.openWindow).toHaveBeenCalledWith(TARGET);
  });
});

describe("sw.js: 発行直後のアクセスキーを表示している画面", () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it("その画面は移さず、新しく開く", async () => {
    const sw = loadServiceWorker();
    const keyScreen = fakeClient("key");
    sw.windows.push(keyScreen);
    await sw.hold(keyScreen);

    await sw.tap();

    expect(keyScreen.navigate).not.toHaveBeenCalled();
    expect(keyScreen.postMessage).not.toHaveBeenCalled();
    expect(sw.openWindow).toHaveBeenCalledWith(TARGET);
  });

  it("ほかに見えているウィンドウがあれば、そちらを移す", async () => {
    const sw = loadServiceWorker();
    const keyScreen = fakeClient("key");
    const other = fakeClient("other");
    sw.windows.push(keyScreen, other);
    await sw.hold(keyScreen);

    await sw.tap();

    expect(keyScreen.navigate).not.toHaveBeenCalled();
    expect(other.navigate).toHaveBeenCalledWith(TARGET);
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it("ホーム画面のアプリでは、開かずに前面へ出すだけにして、画面へ知らせる", async () => {
    const sw = loadServiceWorker();
    const keyScreen = fakeClient("key");
    sw.windows.push(keyScreen);
    await sw.hold(keyScreen, true);

    await sw.tap();

    expect(keyScreen.navigate).not.toHaveBeenCalled();
    expect(sw.openWindow).not.toHaveBeenCalled();
    expect(keyScreen.postMessage).toHaveBeenCalledWith({ type: "vsrec:push-deferred" });
    expect(keyScreen.focus).toHaveBeenCalled();
  });

  it("ホーム画面のアプリでも、ほかに見えているウィンドウがあれば、そちらを移す(見送らない)", async () => {
    const sw = loadServiceWorker();
    const keyScreen = fakeClient("key", false);
    const other = fakeClient("other");
    sw.windows.push(keyScreen, other);
    await sw.hold(keyScreen, true);

    await sw.tap();

    expect(other.navigate).toHaveBeenCalledWith(TARGET);
    expect(keyScreen.navigate).not.toHaveBeenCalled();
    expect(keyScreen.postMessage).not.toHaveBeenCalled();
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it("ホーム画面のアプリで、ほかのウィンドウを移すのに失敗したら、開かずに見送る", async () => {
    const sw = loadServiceWorker();
    const keyScreen = fakeClient("key", false);
    const other = fakeClient("other");
    other.navigate.mockRejectedValue(new Error("not controlled"));
    sw.windows.push(keyScreen, other);
    await sw.hold(keyScreen, true);

    await sw.tap();

    expect(sw.openWindow).not.toHaveBeenCalled();
    expect(keyScreen.postMessage).toHaveBeenCalledWith({ type: "vsrec:push-deferred" });
  });

  it("ホーム画面のアプリで前面へ出すのに失敗しても、開かない", async () => {
    const sw = loadServiceWorker();
    const keyScreen = fakeClient("key");
    keyScreen.focus.mockRejectedValue(new Error("not allowed"));
    sw.windows.push(keyScreen);
    await sw.hold(keyScreen, true);

    await sw.tap();

    expect(sw.openWindow).not.toHaveBeenCalled();
    expect(keyScreen.navigate).not.toHaveBeenCalled();
  });

  it("表示を終えたと知らせたあとは、これまでどおり移す", async () => {
    const sw = loadServiceWorker();
    const keyScreen = fakeClient("key");
    sw.windows.push(keyScreen);
    await sw.hold(keyScreen, true);
    await sw.release(keyScreen);

    await sw.tap();

    expect(keyScreen.navigate).toHaveBeenCalledWith(TARGET);
    expect(keyScreen.postMessage).not.toHaveBeenCalled();
  });

  it("Service Worker が止められて変数が消えても、覚えている(Cache Storage に置く)", async () => {
    const sw = loadServiceWorker();
    const keyScreen = fakeClient("key");
    sw.windows.push(keyScreen);
    await sw.hold(keyScreen);

    const [store] = [...sw.caches.stores.values()];
    expect([...store.keys()]).toEqual([`${ORIGIN}/__sw/reload-hold/key`]);
  });

  it("終わりを知らせずに消えた画面の分は、片付けて無かったことにする", async () => {
    const sw = loadServiceWorker();
    const gone = fakeClient("gone");
    await sw.hold(gone, true);

    const current = fakeClient("current");
    sw.windows.push(current);

    await sw.tap();

    expect(current.navigate).toHaveBeenCalledWith(TARGET);
    const [store] = [...sw.caches.stores.values()];
    expect(store.size).toBe(0);
  });

  it("古い知らせ(30分より前)は信じず、片付ける", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-12T10:00:00Z"));

    const sw = loadServiceWorker();
    const keyScreen = fakeClient("key");
    sw.windows.push(keyScreen);
    await sw.hold(keyScreen, true);

    // 30分ちょうどまでは信じる
    vi.setSystemTime(new Date("2026-12-12T10:30:00Z"));
    await sw.tap();
    expect(keyScreen.navigate).not.toHaveBeenCalled();

    vi.setSystemTime(new Date("2026-12-12T10:30:00.001Z"));
    await sw.tap();
    expect(keyScreen.navigate).toHaveBeenCalledWith(TARGET);
    const [store] = [...sw.caches.stores.values()];
    expect(store.size).toBe(0);
  });

  it("Cache Storage が使えなくても、通知のタップはこれまでどおりに動く", async () => {
    const sw = loadServiceWorker();
    const client = fakeClient("a");
    sw.windows.push(client);
    sw.caches.breakDown();

    await sw.hold(client);
    await sw.tap();

    expect(client.navigate).toHaveBeenCalledWith(TARGET);
  });

  it("関係のない知らせや、送り主の分からない知らせは覚えない", async () => {
    const sw = loadServiceWorker();
    const client = fakeClient("a");

    await sw.message({ source: client, data: { type: "something-else", held: true } });
    await sw.message({ source: client, data: null });
    await sw.message({ source: null, data: { type: "vsrec:reload-hold", held: true } });

    expect(sw.caches.stores.size).toBe(0);
  });

  it("画面の側と、知らせの名前が一致している", async () => {
    const { RELOAD_HOLD_MESSAGE_TYPE, PUSH_DEFERRED_MESSAGE_TYPE } = await import(
      "@app/utils/pageReloadHold"
    );

    expect(SOURCE).toContain(`data.type !== "${RELOAD_HOLD_MESSAGE_TYPE}"`);
    expect(SOURCE).toContain(`postMessage({ type: "${PUSH_DEFERRED_MESSAGE_TYPE}" })`);
  });
});
