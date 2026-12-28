import { toJSTDateString } from "@app/utils/date";
import { isSimilarDecksAvailableOn, VSLAB_PUBLIC_ORIGIN } from "@app/utils/similarDecks";

/*
 * シティリーグ結果のページから、バトラボ(姉妹サービス)の「同じもの」のページへ送る行き先。
 *
 * バトレコの大会・開催日・環境のページには、バトラボに同じ単位のページがある。公式イベントの ID・
 * 開催日・環境の ID はどちらも同じものを使っているので、URL は手元の値だけで組める。
 * デッキの種類のページ(similarDecks の vslabArchetypePageUrl)は「その種類の全体」へ送るが、
 * こちらは「いま見ている大会・日・環境の内訳」へ 1 回で着く。
 *
 * バトラボが扱うのは 2027 シーズン(『30th CELEBRATION』環境)以降だけ。それより前の大会・日・環境の
 * URL は 404 になるので、出すかどうかは呼び出し側が決める(大会と開催日は、分類が 1 件でも
 * 届いているかで決める。届いていれば、バトラボの索引にその大会がある)。
 */

// 大会の詳細(入賞デッキとデッキ種類の内訳)
export function vslabEventPageUrl(officialEventId: number): string {
  return `${VSLAB_PUBLIC_ORIGIN}/events/${officialEventId}`;
}

// 開催日のまとめ(その日の全会場の優勝デッキ・デッキ種類の内訳)。dateParam は "YYYY-MM-DD"
export function vslabEventDatePageUrl(dateParam: string): string {
  return `${VSLAB_PUBLIC_ORIGIN}/events/date/${encodeURIComponent(dateParam)}`;
}

// 環境分析(その環境のデッキシェア・Tier)。バトラボの環境ごとのページは、トップに ?env= を付けた形が正規の URL
export function vslabEnvironmentPageUrl(environmentId: string): string {
  return `${VSLAB_PUBLIC_ORIGIN}/?${new URLSearchParams({ env: environmentId }).toString()}`;
}

/*
 * その環境がバトラボにあるか。開始日が『30th CELEBRATION』(バトラボの最初の環境)以降かで決める。
 * 開始日は上流が "2026-09-16T00:00:00+09:00" の形で返すので、JST の暦日で比べる
 */
export function isVslabEnvironment(environment: { from_date: Date | string }): boolean {
  return isSimilarDecksAvailableOn(toJSTDateString(environment.from_date));
}
