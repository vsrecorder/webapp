import { unstable_isUnrecognizedActionError } from "next/navigation";

import { refreshClientRouterCache } from "@app/actions/routerCache";

/*
 * 先読みした画面(ルーターのキャッシュ)を捨てて、次に開くときに新しい描画を出させる。
 *
 * ホームは先読みした描画結果を最大180秒使い回す。サーバ描画でホームに出しているもの(記録中パネル・
 * 相棒デッキなど)が変わる操作のあとに呼ばないと、操作の前のホームが出る(actions/routerCache.ts)。
 * 失敗しても次の再読み込みや期限切れで追いつくので、待たずに投げっぱなしにする。
 *
 * いま開いているページもサーバで描き直される。開いているページの対象そのものを消した場合は、
 * 別のページへ移り始めてから呼ぶこと(先に呼ぶと、無くなったページの 404 が見えてしまう)。
 *
 * ただし、反映(デプロイ)の前から開いていた画面は、サーバーアクションを呼べない(新しい版に同じ ID の
 * アクションが無く、Next が 409 を返す。本番で反映のたびに出ていた)。その画面は先読みした古いホームを
 * 持ったままなので、次にリンクを押したときにページごと読み込み直して、新しい版と今の状態に合わせる。
 */
export function refreshPrefetchedPages(): void {
  refreshClientRouterCache().catch((error: unknown) => {
    if (unstable_isUnrecognizedActionError(error)) reloadOnNextLinkClick();
  });
}

let reloadOnNextLinkClickArmed = false;

/*
 * 次に同じサイトの中のリンクを押したとき、ルーターの遷移ではなくページごと読み込む。
 *
 * この画面が古い版だと分かったときに使う。読み込み直すと新しい版になり、ルーターのキャッシュ
 * (先読みした古い描画)も捨てられる。その場で再読み込みしないのは、記録の作成や対戦の追加の直後で、
 * 続く画面の動き(作成後の遷移など)を妨げないため。
 * ページが読み込み直されるとこの仕掛けも消えるので、効くのは1回だけ。
 */
function reloadOnNextLinkClick(): void {
  if (reloadOnNextLinkClickArmed || typeof document === "undefined") return;
  reloadOnNextLinkClickArmed = true;

  document.addEventListener(
    "click",
    (event) => {
      // ふつうの左クリックだけ。新しいタブで開く押し方や、すでに止められた押下は触らない
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;

      const url = new URL(link.href);
      if (url.origin !== window.location.origin) return;
      // ページの中の移動(# だけが違う)は、そのままにする
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      // ルーター(Next の Link・HeroUI の Link)に渡さず、ブラウザに読み込ませる
      event.preventDefault();
      event.stopPropagation();
      window.location.assign(url.toString());
    },
    true,
  );
}
