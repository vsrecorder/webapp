import { mutate } from "swr";

import { refreshPrefetchedPages } from "@app/utils/routerCacheClient";

/*
 * Myジムの登録・解除を、ホームのMyジムのパネル(organisms/MyGym/MyGymPanel)へ反映させるための部品。
 */

const MY_GYM_EVENTS_PATH = "/api/users/my_gyms/official_events";

// ホームのMyジムのパネルが SWR に使うキー(期間ごとに別のキーになる)
export function myGymEventsSwrKey(startDate: string, endDate: string): string {
  return `${MY_GYM_EVENTS_PATH}?start_date=${startDate}&end_date=${endDate}`;
}

/*
 * ホームが持っている古いMyジムを捨てる。ホームのパネルの外(トレーナー情報のページ・
 * 「次はどこで対戦する？」のカード)で登録・解除に成功したあとに呼ぶ。
 *
 * 古いものは2か所に残るので、両方を捨てる。片方だけでは古いパネルが出る:
 *   1. 先読みしたホームの描画結果 … 最大180秒そのまま使い回される(routerCacheClient)
 *   2. パネルの取得結果(SWR)      … アプリに戻ってきたときなどに一度でも取り直していると残っていて、
 *                                    サーバ描画で渡される新しい値より優先される
 *
 * 2 は取り直さずに空にする。空ならサーバ描画の値が使われるので、往復が増えない。
 *
 * ホームのパネル自身の登録・解除では呼ばない。表示中の一覧が、取り直すまでのあいだ
 * 最初に渡された古い値へ戻ってしまう(パネルは自分の mutate() で取り直す)。
 */
export function refreshMyGymsOnHome(): void {
  void mutate(
    (key) => typeof key === "string" && key.startsWith(`${MY_GYM_EVENTS_PATH}?`),
    undefined,
    { revalidate: false },
  );
  refreshPrefetchedPages();
}
