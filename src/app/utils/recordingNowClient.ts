import { unstable_isUnrecognizedActionError } from "next/navigation";
import { mutate } from "swr";

import { refreshClientRouterCache } from "@app/actions/routerCache";

import { RECORDING_NOW_BLOCK_IDS } from "@app/utils/dashboardLayout";
import { dropBlocksFromStoredLayout } from "@app/utils/dashboardLayoutClient";

/*
 * 「記録中」をブラウザ側で終わらせるときの後始末。
 * ホーム上部のカードと画面下のバーの両方から呼ぶ(どちらで終えても結果は同じにする)。
 */

/*
 * 画面下のバーが SWR で使うキー。
 *
 * ホームのカードから「記録を終える」を押したときにも、このキーのキャッシュを捨てる
 * 必要がある。カードはサーバ描画なので router.refresh() で消えるが、バーはブラウザから
 * 取っているので、捨てないと終えたはずの記録が下に残り続ける。
 */
export const RECORDING_NOW_SWR_KEY = "/api/recording_now";

/*
 * バーが持っている「記録中」を捨てて取り直させる。
 *
 * バーはブラウザから取っていて、しかも往復を抑えるために60秒は同じ結果を使い回す。
 * 記録中のイベントが変わる操作(記録を作った・対戦を足した・記録を終えた)のあとは、
 * その間引きを飛び越えて今の状態に合わせる必要がある。
 * 呼ばないと、新しく作った記録がバーに出るまで最大1分かかる。
 *
 * あわせてルーターのキャッシュも捨てる。ホーム上部の記録中パネルはサーバ描画で、
 * ホームは先読みした描画結果を最大180秒使い回すため、捨てないと操作の前の
 * (記録中パネルの無い)ホームが出て、再読み込みするまで現れない(routerCache.ts)。
 * 失敗しても次の再読み込みや期限切れで追いつくので、待たずに投げっぱなしにする。
 *
 * ただし、反映(デプロイ)の前から開いていた画面は、サーバーアクションを呼べない(新しい版に同じ ID の
 * アクションが無く、Next が 409 を返す。本番で反映のたびに出ていた)。その画面は先読みした古いホームを
 * 持ったままなので、次にリンクを押したときにページごと読み込み直して、新しい版と今の状態に合わせる。
 */
export function refreshRecordingNow(): void {
  void mutate(RECORDING_NOW_SWR_KEY);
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

/*
 * ホームの骨格の並び(cookie)から「記録中」を取り除く。
 *
 * 骨格(DashboardSkeleton)は「前回このホームが実際に描いた並び」で出るので、
 * 終えたことをここへ反映しないと、次にホームを開いたときに実体の無い骨格だけが
 * 数秒ぶん居座る(ホームは取得が多く、Suspense が解けるまで時間がかかる)。
 *
 * 使用デッキの行の有無でブロックIDが2種類あるため、どちらが書かれていても外す。
 */
export function dropRecordingNowFromStoredLayout(): void {
  dropBlocksFromStoredLayout(RECORDING_NOW_BLOCK_IDS);
}
