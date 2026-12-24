import { useSyncExternalStore } from "react";
import { mutate } from "swr";

/*
 * 戦績の集計を、表示中の部品に取り直させるための部品。
 *
 * 記録情報モーダルは、ホームの「最近の記録」・デッキ一覧・デッキ詳細の上に開く。その中で集計に入る
 * 記録を変える(集計対象外の切り替え・レギュレーションの変更・記録の削除)と、下に出ている戦績
 * (勝率・対戦数・使用率・カレンダー)は取ったときのままで、画面を開き直すまで合わない。
 *
 * 部品ごとに持ち方が違うので、両方へ知らせる:
 *   - SWR で持つもの(デッキ別の戦績・バージョン別の戦績・カレンダー)は、そのキーを取り直す
 *   - 自分の state に持つもの(ホームの各グラフ・デッキ詳細の対戦分析)は、useStatsRevision の
 *     値が変わったら取り直す
 * サーバ描画の値を出している部品と先読みしたホームは、呼び出し側が refreshPrefetchedPages で描き直す。
 */

const STATS_KEY_PATTERN = /^\/api\/users\/[^/]+\/(deck-usage\?|deck-code-usage\?|calendar$)/;

let revision = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

const getRevision = () => revision;

/*
 * 集計に入る記録が変わるたびに進む番号。取得の effect の依存(または useSeededResource の
 * refreshKey)に入れて、進んだら取り直す。マウントした時点の値では取り直さない。
 */
export function useStatsRevision(): number {
  return useSyncExternalStore(subscribe, getRevision, getRevision);
}

// 集計に入る記録を変えた・消したあとに呼ぶ
export function refreshStats(): void {
  revision += 1;
  for (const listener of [...listeners]) listener();

  // 表示していないキーは、次に開いたときの取得で追いつく(待たずに投げっぱなしにする)
  void mutate((key) => typeof key === "string" && STATS_KEY_PATTERN.test(key));
}
