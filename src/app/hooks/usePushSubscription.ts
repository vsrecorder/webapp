"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { isAndroid, isIOS, isIOSPWA, isStandalonePWA } from "@app/utils/platform";

/*
 * Web Push の購読状態と操作(B-1)。
 *
 * - support: この端末で購読できるか。iOS はホーム画面に追加した PWA でしか PushManager が
 *   生えないため、Safari のタブで開いている場合は "ios-needs-install" として区別する
 *   (許諾プロンプトは出さず、ホーム画面追加の案内に任せる)。
 * - permission: ブラウザの許諾状態。"denied" はブラウザ設定でしか戻せない。
 * - subscribed: この端末に購読があり、サーバにも登録済み(とみなせる)か。
 *
 * サーバ側の購読は endpoint で upsert されるため、既存の購読を1日1回だけ再送して
 * 「サーバ側で失効扱いになっている / 別ユーザーに紐づいている」ズレを自己修復する。
 */

export type PushSupport = "supported" | "unsupported" | "ios-needs-install";
export type PushPermission = NotificationPermission | "unsupported";

const RESYNC_KEY = "vsrec:push:resynced-on";

// サインアウトで購読を外したときに RESYNC_KEY へ入れる印。日付ではないので「今日は同期済み」と
// 読まれず、次にログインしたときに購読を作り直して(または再送して)そのアカウントに繋ぎ直す。
// null(自分でオフにした)とも区別するので、サインアウトしただけで通知がオフにはならない。
const SIGNED_OUT_MARK = "signed-out";

// サインアウト時の解除リクエストの上限。通信が詰まってもサインアウト自体は待たせない
const SIGN_OUT_UNSUBSCRIBE_TIMEOUT_MS = 3000;

// 通信そのものが失敗したときの結果。登録できていないので失効の判定もできない
const failedSubscribe = { ok: false, wasRevoked: false } as const;

// navigator.serviceWorker.ready は SW の登録が失敗すると永遠に解決しない(拒否もされない)。
// その場合に ready が立たず UI が出ないままになるのを防ぐため、上限を置いて諦める。
const SERVICE_WORKER_READY_TIMEOUT_MS = 8000;

function serviceWorkerReady(): Promise<ServiceWorkerRegistration> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("service worker is not ready")),
      SERVICE_WORKER_READY_TIMEOUT_MS,
    );
    navigator.serviceWorker.ready.then(
      (registration) => {
        clearTimeout(timer);
        resolve(registration);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

function detectSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";

  if (isIOS() && !isStandalonePWA()) return "ios-needs-install";

  const hasApi =
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

  return hasApi ? "supported" : "unsupported";
}

// 購読端末の種別。core-apiserver の entity.PushPlatform* と一致させる。
export function detectPushPlatform(): string {
  if (isIOSPWA()) return "ios-pwa";
  if (isAndroid()) return "android";
  return "desktop";
}

// VAPID 公開鍵(base64url)を PushManager.subscribe が受け取る形にする
function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  // applicationServerKey は ArrayBuffer を裏に持つ typed array を要求する(SharedArrayBuffer 不可)
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

function todayJST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(new Date());
}

type SubscribeResult = {
  ok: boolean;
  // サーバ側でこの endpoint が失効(revoked)扱いのまま残っていた。
  // 配信側が 404/410 や連続失敗で失効させた購読は、同じ endpoint で登録し直しても
  // 大抵そのまま届かないため、呼び出し側は購読を作り直す。
  wasRevoked: boolean;
};

async function postSubscription(subscription: PushSubscription): Promise<SubscribeResult> {
  const json = subscription.toJSON();
  const res = await fetch("/api/users/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: json.keys,
      platform: detectPushPlatform(),
    }),
  });

  if (!res.ok) return { ok: false, wasRevoked: false };

  // 失効していたかはおまけの情報なので、読めなくても登録の成否は変えない。
  // json() が無い・本文が空といった場合に同期で投げることもあるので try で包む
  let body: { was_revoked?: unknown } | null = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  return { ok: true, wasRevoked: body?.was_revoked === true };
}

/*
 * 許諾済みなのに購読が消えている状態から、購読を作り直す。
 *
 * 購読はブラウザ側の都合(鍵のローテーション、プッシュサービスでの失効)で無くなることがある。
 * 放っておくと通知だけが静かに止まり、permission は "granted" のままなので
 * soft ask(PushPermissionPrompt は permission === "default" のときしか出ない)にも掛からず、
 * プロフィールの「通知」から入れ直すまで戻らない。
 *
 * 許諾は済んでいるので subscribe() は許諾ダイアログを出さない = ユーザーの操作を伴わずに直せる。
 * SW 側にも pushsubscriptionchange の受け口があるが、Chrome では発火しないことがあるため、
 * アプリを開いたこちら側でも確実に拾う。
 */
async function resubscribe(
  registration: ServiceWorkerRegistration,
): Promise<PushSubscription | null> {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!vapidPublicKey) return null;

  return registration.pushManager
    .subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    })
    .catch(() => null);
}

/*
 * サインアウトの直前に呼び、この端末の購読をサーバから外してブラウザ側も解除する。
 *
 * 外さないと、ログアウトした端末にもそのアカウントの push(週次レポートの戦績など)が届き続け、
 * 同じ端末で別のアカウントにログインしても、その日の再同期までは前のアカウントの通知が届く。
 * サーバへの解除はセッションが要るので、必ず signOut() より前に呼ぶこと。
 * 失敗してもサインアウトは止めない(外し損ねた購読は、届かなければ 410 で失効する)。
 */
export async function detachPushSubscriptionOnSignOut(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

  try {
    // ready は SW が無いと解決しないので、登録済みのものだけをその場で引く
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    if (!subscription) return;

    await fetch("/api/users/push/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
      signal: AbortSignal.timeout(SIGN_OUT_UNSUBSCRIBE_TIMEOUT_MS),
    }).catch(() => {});
    await subscription.unsubscribe();

    // オンにしていた端末だけ印を付け替える(オフにしていた端末を勝手にオンにしない)
    if (localStorage.getItem(RESYNC_KEY) !== null) {
      localStorage.setItem(RESYNC_KEY, SIGNED_OUT_MARK);
    }
  } catch (e) {
    console.error("Failed to detach push subscription on sign out:", e);
  }
}

export function usePushSubscription() {
  const [ready, setReady] = useState(false);
  const [support, setSupport] = useState<PushSupport>("unsupported");
  const [permission, setPermission] = useState<PushPermission>("unsupported");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  // マウント時の確認(下の effect)の全体。表示が決まったあとも、サーバへの再送が裏で続く。
  // オン・オフの操作は、これが終わるのを待ってから始める(subscribe / unsubscribe を参照)
  const initialSyncRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    let cancelled = false;

    initialSyncRef.current = (async () => {
      const detected = detectSupport();
      if (detected !== "supported") {
        if (!cancelled) {
          setSupport(detected);
          setReady(true);
        }
        return;
      }

      // 許諾がまだ(未選択・拒否)なら、購読の有無によらず「オフ」と決まる。Service Worker の準備を
      // 待たずに表示を決める。初めて開いた端末は Service Worker の登録から始まるので、待つと
      // そのあいだ(長いと数秒、登録に失敗すると SERVICE_WORKER_READY_TIMEOUT_MS まで)カードが
      // 骨格のままになる。Service Worker が使えるかの確認は下で続け、使えなければ非対応へ切り替える
      const permissionAtMount = Notification.permission;
      if (permissionAtMount !== "granted" && !cancelled) {
        setSupport(detected);
        setPermission(permissionAtMount);
        setSubscribed(false);
        setReady(true);
      }

      try {
        const registration = await serviceWorkerReady();
        const existing = await registration.pushManager.getSubscription();
        if (cancelled) return;

        const granted = Notification.permission === "granted";
        setSupport(detected);
        setPermission(Notification.permission);
        setSubscribed(existing !== null && granted);

        if (!granted) return;

        // 許諾済みなのに購読が無いのは、ブラウザ側で失効したということ。作り直して繋ぎ直す。
        //
        // 「自分で解除した」場合と区別する必要がある(区別しないと、通知をオフにした直後の
        // リロードで勝手に購読が復活する)。unsubscribe() は RESYNC_KEY を消すので、
        // **RESYNC_KEY が残っている = かつて購読していて、自分では解除していない**を条件にする。
        let subscription = existing;
        // 作り直した購読は endpoint が変わっているため、日次の間引きに関係なく送る
        let mustPost = false;

        if (!subscription && localStorage.getItem(RESYNC_KEY) !== null) {
          subscription = await resubscribe(registration);
          if (cancelled) return;
          if (subscription) {
            setSubscribed(true);
            mustPost = true;
          }
        }

        if (!subscription) return;

        // ここで表示は決まった(購読あり)。この先はサーバへの再送で、通信を待つ。
        // 以前は再送が終わるまで ready を立てなかったので、端末の状態は分かっているのに、
        // カードはその通信のあいだ骨格(初めて開いた端末)や前回の形のままだった。
        // 再送は裏で続ける。その結果で表示が変わるのは、サーバ側で失効していて作り直しにも
        // 失敗したときだけ(下の setSubscribed(false))。
        setReady(true);

        // 1日1回だけサーバへ再送して同期する(失敗しても表示には影響させない)
        const today = todayJST();
        if (mustPost || localStorage.getItem(RESYNC_KEY) !== today) {
          const result = await postSubscription(subscription).catch(() => failedSubscribe);
          if (cancelled) return;
          if (result.ok) localStorage.setItem(RESYNC_KEY, today);

          // サーバ側で失効していた購読は、登録し直して revoked_at が消えても endpoint 自体は
          // 死んでいることが多い(404/410 で失効したもの、古い VAPID 鍵で作られたもの)。
          // 端末には購読オブジェクトが残るため端末だけでは気付けず、放っておくと
          // 「設定上はオンなのに一通も届かない」状態が続く。作り直して繋ぎ直す。
          // 直前に作り直したばかり(mustPost)のものは対象外。
          if (result.wasRevoked && !mustPost) {
            await subscription.unsubscribe().catch(() => {});

            const fresh = await resubscribe(registration);
            if (cancelled) return;

            if (fresh) {
              const renewed = await postSubscription(fresh).catch(() => failedSubscribe);
              if (cancelled) return;
              setSubscribed(renewed.ok);
              if (renewed.ok) localStorage.setItem(RESYNC_KEY, today);
            } else {
              // 作り直せなかった。許諾は残っているので、次に開いたときに
              // 「購読が無い」経路(resubscribe)で拾い直される
              setSubscribed(false);
            }
          }
        }
      } catch {
        // SW が使えない(登録失敗・タイムアウト)なら購読もできないので非対応として扱う
        if (!cancelled) {
          setSupport("unsupported");
          setPermission(Notification.permission);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // マウント時の確認が裏で続いていれば、終わるのを待つ。
  //
  // 表示が決まった時点で ready を立てるので、サーバへの再送の途中でもボタンは押せる。
  // 待たずに始めると、たとえば「オフ」の処理のあとに裏の再送が終わって再同期の日付
  // (RESYNC_KEY)を書き戻し、次に開いたときの自動復旧で、オフにしたはずの通知が復活する。
  const waitForInitialSync = useCallback(async () => {
    await initialSyncRef.current?.catch(() => {});
  }, []);

  // 許諾を求め、許可されたら購読してサーバへ登録する。成功したら true。
  // 必ずユーザー操作(ボタン押下)を起点に呼ぶこと。
  const subscribe = useCallback(async (): Promise<boolean> => {
    if (support !== "supported") return false;

    const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidPublicKey) {
      console.error("NEXT_PUBLIC_VAPID_PUBLIC_KEY is not set");
      return false;
    }

    setBusy(true);
    try {
      // 許諾を求める前には待たない。待つと、ボタンを押してから許諾の問い合わせまでに間が空き、
      // ブラウザが「利用者の操作の中での呼び出し」と見なさなくなる(Safari は問い合わせを出さない)。
      // 許諾がまだのときは、裏で続いている処理はそもそも無い(再送は許諾済みのときだけ走る)
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") return false;

      await waitForInitialSync();

      const registration = await serviceWorkerReady();
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        }));

      const { ok } = await postSubscription(subscription);
      if (!ok) throw new Error("failed to register push subscription");

      localStorage.setItem(RESYNC_KEY, todayJST());
      setSubscribed(true);
      return true;
    } catch (e) {
      console.error(e);
      return false;
    } finally {
      setBusy(false);
    }
  }, [support, waitForInitialSync]);

  // この端末の購読を解除し、サーバ側も revoke する。
  const unsubscribe = useCallback(async (): Promise<boolean> => {
    if (support !== "supported") return false;

    setBusy(true);
    try {
      await waitForInitialSync();

      const registration = await serviceWorkerReady();
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        // サーバ側の解除が失敗しても端末側は解除する(送っても届かないだけで、
        // 失効は 410 で自動的に検知される)
        await fetch("/api/users/push/unsubscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => {});
        await subscription.unsubscribe();
      }
      // このキーは再同期の日付であると同時に「自分でオフにしたか」の印も兼ねる。
      // 消しておかないと、次にこのページを開いたときの自動復旧(resubscribe)が
      // ブラウザ都合の失効と区別できず、オフにしたはずの通知が復活する。
      localStorage.removeItem(RESYNC_KEY);
      setSubscribed(false);
      return true;
    } catch (e) {
      console.error(e);
      return false;
    } finally {
      setBusy(false);
    }
  }, [support, waitForInitialSync]);

  return { ready, support, permission, subscribed, busy, subscribe, unsubscribe };
}
