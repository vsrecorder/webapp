// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  detachPushSubscriptionOnSignOut,
  usePushSubscription,
} from "@app/hooks/usePushSubscription";

// 実装と同じキー。再同期の日付であると同時に「自分でオフにしていない」印も兼ねる
const RESYNC_KEY = "vsrec:push:resynced-on";

// base64url であればよい(urlBase64ToUint8Array が atob で復号できる形)
const VAPID_KEY =
  "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";

const UA_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

function makeSubscription(endpoint: string): PushSubscription {
  return {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: "p256dh-value", auth: "auth-value" } }),
    unsubscribe: vi.fn().mockResolvedValue(true),
  } as unknown as PushSubscription;
}

// SW・PushManager・Notification の最小モック。
// 見たいのは「getSubscription が null を返したときに subscribe を呼ぶかどうか」だけ。
function stubPushEnvironment(options: {
  existing: PushSubscription | null;
  permission: NotificationPermission;
  // /api/users/push/subscribe が返す was_revoked(サーバ側で失効扱いだったか)
  wasRevoked?: boolean;
}) {
  const subscribe = vi.fn().mockResolvedValue(makeSubscription("https://push.example/new"));
  const registration = {
    pushManager: {
      getSubscription: vi.fn().mockResolvedValue(options.existing),
      subscribe,
    },
  };

  Object.defineProperty(navigator, "serviceWorker", {
    value: { ready: Promise.resolve(registration) },
    configurable: true,
  });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: options.permission });

  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ was_revoked: options.wasRevoked ?? false }),
  });
  vi.stubGlobal("fetch", fetchMock);

  const unsubscribe = options.existing
    ? (options.existing.unsubscribe as ReturnType<typeof vi.fn>)
    : vi.fn();

  return { subscribe, fetchMock, unsubscribe };
}

function subscribeCalls(fetchMock: ReturnType<typeof vi.fn>): unknown[][] {
  return fetchMock.mock.calls.filter((call) => call[0] === "/api/users/push/subscribe");
}

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", VAPID_KEY);
  Object.defineProperty(navigator, "userAgent", { value: UA_ANDROID, configurable: true });
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("usePushSubscription の購読の自動復旧", () => {
  it("許諾済みなのに購読が消えていたら、作り直してサーバへ登録する", async () => {
    // 昨日まで購読していた端末。日付が残っている = 自分でオフにしたわけではない
    localStorage.setItem(RESYNC_KEY, "2020-01-01");
    const { subscribe, fetchMock } = stubPushEnvironment({
      existing: null,
      permission: "granted",
    });

    const { result } = renderHook(() => usePushSubscription());
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(subscribe).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.subscribed).toBe(true));
    // 作り直した購読は endpoint が変わっているので、日次の間引きに関係なく送る
    expect(subscribeCalls(fetchMock)).toHaveLength(1);
  });

  it("自分でオフにした端末(印が消えている)では作り直さない", async () => {
    const { subscribe, fetchMock } = stubPushEnvironment({
      existing: null,
      permission: "granted",
    });

    const { result } = renderHook(() => usePushSubscription());
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(subscribe).not.toHaveBeenCalled();
    expect(result.current.subscribed).toBe(false);
    expect(subscribeCalls(fetchMock)).toHaveLength(0);
  });

  it("許諾されていなければ作り直さない", async () => {
    localStorage.setItem(RESYNC_KEY, "2020-01-01");
    const { subscribe } = stubPushEnvironment({ existing: null, permission: "default" });

    const { result } = renderHook(() => usePushSubscription());
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(subscribe).not.toHaveBeenCalled();
    expect(result.current.subscribed).toBe(false);
  });

  // サーバ側が失効させた購読は、登録し直して revoked_at が消えても endpoint 自体は
  // 死んでいることが多い。端末には購読オブジェクトが残るため端末だけでは気付けず、
  // 放っておくと「設定上はオンなのに一通も届かない」状態が続く
  it("サーバ側で失効していたと返されたら、購読を作り直して登録し直す", async () => {
    localStorage.setItem(RESYNC_KEY, "2020-01-01");
    const existing = makeSubscription("https://push.example/revoked");
    const { subscribe, fetchMock, unsubscribe } = stubPushEnvironment({
      existing,
      permission: "granted",
      wasRevoked: true,
    });

    const { result } = renderHook(() => usePushSubscription());
    await waitFor(() => expect(result.current.ready).toBe(true));

    // 死んだ購読を捨ててから作り直す
    await waitFor(() => expect(subscribe).toHaveBeenCalledTimes(1));
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    // 1回目は失効していた購読、2回目は作り直した購読
    await waitFor(() => expect(subscribeCalls(fetchMock)).toHaveLength(2));
    expect(result.current.subscribed).toBe(true);
  });

  it("失効していなければ作り直さない", async () => {
    localStorage.setItem(RESYNC_KEY, "2020-01-01");
    const existing = makeSubscription("https://push.example/alive");
    const { subscribe, unsubscribe, fetchMock } = stubPushEnvironment({
      existing,
      permission: "granted",
      wasRevoked: false,
    });

    const { result } = renderHook(() => usePushSubscription());
    await waitFor(() => expect(result.current.ready).toBe(true));
    await waitFor(() => expect(subscribeCalls(fetchMock)).toHaveLength(1));

    expect(subscribe).not.toHaveBeenCalled();
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(result.current.subscribed).toBe(true);
  });

  it("購読が生きているときは作り直さず、日次の再同期だけを行う", async () => {
    localStorage.setItem(RESYNC_KEY, "2020-01-01");
    const { subscribe, fetchMock } = stubPushEnvironment({
      existing: makeSubscription("https://push.example/existing"),
      permission: "granted",
    });

    const { result } = renderHook(() => usePushSubscription());
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.subscribed).toBe(true);
    expect(subscribe).not.toHaveBeenCalled();
    await waitFor(() => expect(subscribeCalls(fetchMock)).toHaveLength(1));
    // 送れたら当日として記録し、次の表示では送らない
    expect(localStorage.getItem(RESYNC_KEY)).not.toBe("2020-01-01");
  });
});

describe("usePushSubscription の表示とサーバへの再送", () => {
  // 返すのを止めておける fetch。サーバへの再送が終わっていない間の状態を作る
  function stubPendingFetch(existing: PushSubscription) {
    stubPushEnvironment({ existing, permission: "granted" });

    const releases: Array<() => void> = [];
    const calls: string[] = [];
    const fetchMock = vi.fn((url: string) => {
      calls.push(url);

      return new Promise((resolve) => {
        releases.push(() => resolve({ ok: true, json: async () => ({ was_revoked: false }) }));
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    return { calls, releaseAll: () => releases.splice(0).forEach((release) => release()) };
  }

  it("購読が生きていれば、サーバへの再送の応答を待たずに表示を決める", async () => {
    // 昨日同期した端末。今日はまだなので、開いたときに1回再送する
    localStorage.setItem(RESYNC_KEY, "2020-01-01");
    const { calls, releaseAll } = stubPendingFetch(makeSubscription("https://push.example/alive"));

    const { result } = renderHook(() => usePushSubscription());

    // 再送は出ているが、まだ返っていない。それでも表示は決まっている
    // (以前は応答が返るまで ready が立たず、カードは骨格や前回の形のままだった)
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.subscribed).toBe(true);
    expect(calls).toEqual(["/api/users/push/subscribe"]);
    expect(localStorage.getItem(RESYNC_KEY)).toBe("2020-01-01");

    // 再送が返ると、同期した日付を書く
    releaseAll();
    await waitFor(() => expect(localStorage.getItem(RESYNC_KEY)).not.toBe("2020-01-01"));
    expect(result.current.subscribed).toBe(true);
  });

  it.each(["default", "denied"] as const)(
    "許諾が %s なら、Service Worker の準備を待たずに表示を決める",
    async (permission) => {
      stubPushEnvironment({ existing: null, permission });
      // 初めて開いた端末: Service Worker の登録がまだ終わらない
      let becomeReady: (registration: unknown) => void = () => {};
      Object.defineProperty(navigator, "serviceWorker", {
        value: { ready: new Promise((resolve) => (becomeReady = resolve)) },
        configurable: true,
      });

      const { result } = renderHook(() => usePushSubscription());

      await waitFor(() => expect(result.current.ready).toBe(true));
      expect(result.current.support).toBe("supported");
      expect(result.current.permission).toBe(permission);
      expect(result.current.subscribed).toBe(false);

      // あとから準備ができても、表示は変わらない
      becomeReady({ pushManager: { getSubscription: vi.fn().mockResolvedValue(null) } });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(result.current.support).toBe("supported");
      expect(result.current.subscribed).toBe(false);
    },
  );

  it("許諾がまだでも、Service Worker が使えないと分かったら非対応へ切り替える", async () => {
    stubPushEnvironment({ existing: null, permission: "default" });
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: Promise.reject(new Error("registration failed")) },
      configurable: true,
    });

    const { result } = renderHook(() => usePushSubscription());

    await waitFor(() => expect(result.current.support).toBe("unsupported"));
    expect(result.current.ready).toBe(true);
  });

  it("許諾済みのときは、購読の有無が分かるまで表示を決めない", async () => {
    stubPushEnvironment({ existing: null, permission: "granted" });
    let becomeReady: (registration: unknown) => void = () => {};
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: new Promise((resolve) => (becomeReady = resolve)) },
      configurable: true,
    });

    const { result } = renderHook(() => usePushSubscription());

    // 購読しているかどうかは Service Worker に聞かないと分からない。分かる前に「オフ」と
    // 出すと、オンの端末で「オフ → オン」と切り替わって見える
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current.ready).toBe(false);

    becomeReady({
      pushManager: {
        getSubscription: vi.fn().mockResolvedValue(makeSubscription("https://push.example/alive")),
      },
    });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.subscribed).toBe(true);
  });

  it("再送の途中で「オフ」にしても、再送が終わってから解除し、オンの印を書き戻さない", async () => {
    localStorage.setItem(RESYNC_KEY, "2020-01-01");
    const existing = makeSubscription("https://push.example/alive");
    const { calls, releaseAll } = stubPendingFetch(existing);

    const { result } = renderHook(() => usePushSubscription());
    await waitFor(() => expect(result.current.ready).toBe(true));

    // 再送がまだ返っていないうちに「オフ」を押す
    let finished = false;
    const turnedOff = result.current.unsubscribe().then((ok) => {
      finished = true;
      return ok;
    });

    // 再送が終わるまでは、解除を始めない(サーバへの解除も、端末側の解除も)
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(finished).toBe(false);
    expect(calls).toEqual(["/api/users/push/subscribe"]);
    expect(existing.unsubscribe).not.toHaveBeenCalled();

    // 再送が返る → 解除が進む(サーバへの解除の fetch も返す)
    releaseAll();
    await waitFor(() => expect(calls).toContain("/api/users/push/unsubscribe"));
    releaseAll();

    await expect(turnedOff).resolves.toBe(true);
    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);

    // 「自分でオフにした」印(キーが無い)で終わる。再送があとから日付を書き戻すと、
    // 次に開いたときの自動復旧で、オフにしたはずの通知が復活する
    expect(localStorage.getItem(RESYNC_KEY)).toBeNull();
    await waitFor(() => expect(result.current.subscribed).toBe(false));
  });
});

describe("detachPushSubscriptionOnSignOut(サインアウト時の購読の解除)", () => {
  // サインアウトの経路では ready を待たず、登録済みの SW をその場で引く
  function stubRegistration(existing: PushSubscription | null, fetchImpl?: () => Promise<unknown>) {
    const registration = { pushManager: { getSubscription: vi.fn().mockResolvedValue(existing) } };
    Object.defineProperty(navigator, "serviceWorker", {
      value: { getRegistration: vi.fn().mockResolvedValue(registration) },
      configurable: true,
    });
    const fetchMock = vi.fn(fetchImpl ?? (() => Promise.resolve({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    return { fetchMock };
  }

  it("サーバから外してからブラウザ側も解除し、次のログインで繋ぎ直せる印を残す", async () => {
    localStorage.setItem(RESYNC_KEY, "2020-01-01");
    const existing = makeSubscription("https://push.example/existing");
    const { fetchMock } = stubRegistration(existing);

    await detachPushSubscriptionOnSignOut();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/users/push/unsubscribe");
    expect(JSON.parse(init.body as string)).toEqual({ endpoint: "https://push.example/existing" });
    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
    // 日付でも null でもない印。null だと「自分でオフにした」扱いになり、ログインし直しても戻らない
    const mark = localStorage.getItem(RESYNC_KEY);
    expect(mark).not.toBeNull();
    expect(mark).not.toBe("2020-01-01");
  });

  it("サーバへの解除が失敗してもブラウザ側は解除する", async () => {
    localStorage.setItem(RESYNC_KEY, "2020-01-01");
    const existing = makeSubscription("https://push.example/existing");
    stubRegistration(existing, () => Promise.reject(new Error("network")));

    await detachPushSubscriptionOnSignOut();

    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("購読が無ければ何も送らない", async () => {
    const { fetchMock } = stubRegistration(null);

    await detachPushSubscriptionOnSignOut();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("自分でオフにしていた端末(印が無い)をオンの扱いにしない", async () => {
    const existing = makeSubscription("https://push.example/existing");
    stubRegistration(existing);

    await detachPushSubscriptionOnSignOut();

    expect(localStorage.getItem(RESYNC_KEY)).toBeNull();
  });

  it("サインアウト後にログインし直すと、購読を作り直してそのアカウントで登録する", async () => {
    localStorage.setItem(RESYNC_KEY, "2020-01-01");
    stubRegistration(makeSubscription("https://push.example/existing"));
    await detachPushSubscriptionOnSignOut();

    // ログインし直した後の表示。ブラウザ側の購読は消えているが許諾は残っている
    const { subscribe, fetchMock } = stubPushEnvironment({ existing: null, permission: "granted" });
    const { result } = renderHook(() => usePushSubscription());
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(subscribe).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(subscribeCalls(fetchMock)).toHaveLength(1));
  });
});
