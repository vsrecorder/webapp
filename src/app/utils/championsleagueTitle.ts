/*
 * 大型大会(チャンピオンズリーグ・PJCS)のタブの題名(検索結果の見出しにもなる)。
 *
 * シティリーグの個別ページ(cityleagueResultTitle)と同じく、優勝デッキの呼び名が分かれば大会名の
 * すぐ後ろに置く。以前は「チャンピオンズリーグ2027 千葉 結果・優勝デッキ」で、何のデッキが勝ったかは
 * 説明文にしか無かった(2026-12-27)。呼びようがない(結果がまだ無い・デッキコード未掲載・内訳が取れない)
 * ときは、これまでの形にする。
 */

// 題名の末尾。優勝デッキを書けたときは「優勝デッキ」を繰り返さない
const WITH_WINNER = "結果・入賞デッキ";
const WITHOUT_WINNER = "結果・優勝デッキ";

/*
 * 大会全体のページ。優勝は代表の区分(マスター。無ければ並びで最初の区分)の 1 件だけを載せるので、
 * どの区分の優勝かを添える(「マスター優勝は…」)。区分名が無ければ「優勝は…」だけにする。
 */
export function championsleagueScheduleTitle(
  scheduleTitle: string,
  headline: { leagueTitle: string; deckName: string } | null,
): string {
  const title = scheduleTitle.trim();

  if (headline?.deckName) {
    return `${title} ${headline.leagueTitle}優勝は${headline.deckName}｜${WITH_WINNER}`;
  }

  return `${title} ${WITHOUT_WINNER}`;
}

/*
 * 区分ごとのページ。1日目大会と2日目大会に分かれた区分は優勝が 2 人いるので、デッキの呼び名を
 * 「 / 」で並べる(同じ呼び名は 1 つにまとめ、呼びようのないものは省く)。
 */
export function championsleagueLeaguePageTitle(
  scheduleTitle: string,
  leagueName: string,
  winnerDeckNames: string[],
): string {
  const head = `${scheduleTitle.trim()} ${leagueName}`;
  const deckNames = [...new Set(winnerDeckNames.filter((name) => name !== ""))];

  if (deckNames.length > 0) {
    return `${head} 優勝は${deckNames.join(" / ")}｜${WITH_WINNER}`;
  }

  return `${head} ${WITHOUT_WINNER}`;
}

// SNS のカードに出す題名(og:title・twitter:title・画像の代替テキスト)。以前の題名のまま。
// X は画像の下端にこの題名の帯を重ねるので、優勝デッキ名を足して長くしない。
// leagueName は区分ページのときだけ渡す
export function championsleagueSocialTitle(scheduleTitle: string, leagueName?: string): string {
  const head = leagueName ? `${scheduleTitle.trim()} ${leagueName}` : scheduleTitle.trim();

  return `${head} ${WITHOUT_WINNER}`;
}
