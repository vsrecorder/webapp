/*
 * サイトマップに載せる更新日(lastmod)の決め方。
 *
 * 以前は、個別の大会ページの更新日に開催日だけを入れていた(結果が確定した大会は内容が変わらないので、
 * 読み直さなくてよいと伝えるため)。2026-12-27 に全ページの題名・見出し・本文(カード名・関連リンク)を
 * 変えたが、サイトマップは「開催日から変わっていない」と伝え続けていて、新しい題名を読み直してもらう
 * きっかけが無かった(Googlebot が取りに来る個別ページは 1 日 60〜200 件、全 8,806 件)。
 *
 * 更新日は「中身の日付(開催日など)」と「ページの作りを変えた日」の新しいほうにする。
 */

/*
 * ページの作り(題名・見出し・本文・リンク)を変えた日。検索結果に出るものが変わる直しをしたら、
 * その種類の日付を本番に反映した日にする。細かな直しでは変えない(中身が変わっていないのに更新日だけ
 * 動かすと、検索エンジンは更新日を当てにしなくなる)。
 */
export const PAGE_REVISED_AT = {
  // 個別の大会ページ: 題名・見出しに優勝デッキ名と開催日、カード名の一覧、関連リンク(#250・#252・#256・#260)
  event: "2026-12-27T21:33:00+09:00",
  // 大型大会の大会ページ・区分ページ: 題名に優勝デッキ名(#261)
  championsleague: "2026-12-27T23:21:00+09:00",
  // 開催日・月・シーズン・環境のまとめ: 題名・説明・見出し、各行の優勝デッキ(#256・#258)
  hub: "2026-12-27T20:41:00+09:00",
} as const;

// 中身の日付と、ページの作りを変えた日の、新しいほう。中身の日付が読めなければ、作りを変えた日
export function sitemapLastModified(contentDate: Date | string | undefined, revisedAt: string): Date {
  const revised = new Date(revisedAt);
  const content = contentDate === undefined ? NaN : new Date(contentDate).getTime();

  return Number.isNaN(content) || content < revised.getTime() ? revised : new Date(content);
}

// キーごとに、いちばん新しい日付を覚える(まとめページの「最後に結果が増えた日」を出すのに使う)
export function keepLatest(latest: Map<string, number>, key: string, date: Date | string): void {
  const time = new Date(date).getTime();
  if (Number.isNaN(time)) return;

  const current = latest.get(key);
  if (current === undefined || current < time) latest.set(key, time);
}
