/*
 * 「いまページを読み込み直されると、取り返しがつかない表示」が出ている間の目印。
 *
 * 発行直後のアクセスキーは、その画面でしか見られない(サーバにはハッシュしか残らない)。
 * 表示している部品(CreateApiTokenModal)は、自分では router.refresh() も読み込み直しもしないが、
 * 画面の外の仕組みは止めていなかった。アップデート中の覆い(UpdateOverlay)は、復旧したときに
 * router.refresh() を呼び(取得に失敗すると Next がページ全体を読み込み直す)、計画メンテナンスと
 * 分かったときはページを読み込み直す。どちらもキーが消える。
 *
 * 表示する側は holdPageReload() で目印を置き、消すときに返り値を呼んで外す。
 * 読み込み直す側は isPageReloadHeld() を見て、置かれている間は見送る。
 *
 * 見送った router.refresh() は、目印を置いた側が外したあとで自分で呼ぶこと
 * (アクセスキーのカードは、発行のあとモーダルが閉じてから呼んでいる)。
 *
 * 目印の有無は Service Worker にも知らせる(push 通知のタップで、この画面を移させないため。
 * 下の announceToServiceWorker)。
 */
import { isStandalonePWA } from "@app/utils/platform";

let holds = 0;

/** Service Worker(public/sw.js)へ送る、目印の有無の知らせ。type は sw.js と一致させること */
export const RELOAD_HOLD_MESSAGE_TYPE = "vsrec:reload-hold";

/** Service Worker から届く、「通知のタップを開かずに見送った」という知らせ */
export const PUSH_DEFERRED_MESSAGE_TYPE = "vsrec:push-deferred";

/*
 * 目印の有無を Service Worker へ知らせる。
 *
 * push 通知のタップは Service Worker が受け、見えているウィンドウを通知のリンク先へ移す。
 * パソコンや Android は移る前にブラウザが確認を出す(beforeunload)が、iOS は出さないので、
 * 控える前のキーが消える。Service Worker に知らせておき、この画面を避けてもらう。
 *
 * singleWindow は、ホーム画面のアプリ(standalone 表示)として開いているかどうか。iOS では
 * ウィンドウが1つしか無く、新しく開いてもこの画面が置き換わる。Android も、起動中のアプリを
 * 開き直すと同じ画面が移ることがある(確認が出るかは確かめられていない)ので、同じ扱いにする。
 * このとき Service Worker は開かずに見送り、通知はベルに残る。
 *
 * 知らせが届かなくても(Service Worker が無い・古い)、これまでどおりに動くだけで害はない。
 */
function announceToServiceWorker(held: boolean) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

  navigator.serviceWorker.ready
    .then((registration) => {
      registration.active?.postMessage({
        type: RELOAD_HOLD_MESSAGE_TYPE,
        held,
        singleWindow: isStandalonePWA(),
      });
    })
    .catch(() => {});
}

/** 目印を置く。返り値を呼ぶと外れる(2回呼んでも1回ぶんしか外れない) */
export function holdPageReload(): () => void {
  holds += 1;
  if (holds === 1) announceToServiceWorker(true);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds === 0) announceToServiceWorker(false);
  };
}

/** 読み込み直しを見送るべきか */
export function isPageReloadHeld(): boolean {
  return holds > 0;
}
