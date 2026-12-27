import { CityleagueTerm, findTermByDate } from "@app/utils/cityleague";

/*
 * 大会をまとめたページ(開催日・開催月・シーズン・環境)の「前」と「次」を決める。
 *
 * これらのページからほかのまとめページへ進む道は、以前は上の索引(「開催日から探す」など)へ
 * 戻る1本だけだった。開催日のページは 800 以上あるのに、隣の日へ行くには索引へ戻って探し直す
 * 必要があり、検索エンジンから見ても、索引の1ページに全部のリンクがぶら下がっているだけだった。
 * 前後を直接つなぐと、利用者は続けて見られ、まとめページどうしが鎖のようにつながる。
 *
 * 取得を伴わない純粋な関数だけを置く。
 */

export type Adjacent<T> = {
  // 1つ前(古いほう)。無ければ最初のページ
  older?: T;
  // 1つ次(新しいほう)。無ければ最新のページ
  newer?: T;
};

// 文字列の大小が新旧と一致するキー(開催日 "2026-12-26"・開催月 "2026-12")の、前と次。
// keys は結果のあるものだけを渡す(順不同・重複ありでよい)
export function adjacentKeys(keys: Iterable<string>, key: string): Adjacent<string> {
  let older: string | undefined;
  let newer: string | undefined;

  for (const candidate of keys) {
    if (candidate < key && (older === undefined || candidate > older)) older = candidate;
    if (candidate > key && (newer === undefined || candidate < newer)) newer = candidate;
  }

  return { older, newer };
}

/*
 * 期間(シーズン・環境)の、前と次。結果が1件も無い期間(これから始まるシーズンなど)は
 * ページ自体が無いので飛ばす。dateParams は結果のある大会の開催日(重複ありでよい)。
 */
export function adjacentTerms(
  terms: CityleagueTerm[],
  dateParams: Iterable<string>,
  id: string,
): Adjacent<CityleagueTerm> {
  const idsWithResults = new Set<string>();
  for (const dateParam of new Set(dateParams)) {
    const term = findTermByDate(terms, dateParam);
    if (term) idsWithResults.add(term.id);
  }

  const ordered = terms
    .filter((term) => term.id === id || idsWithResults.has(term.id))
    .sort((a, b) => new Date(a.from_date).getTime() - new Date(b.from_date).getTime());
  const index = ordered.findIndex((term) => term.id === id);

  if (index === -1) return {};

  return { older: ordered[index - 1], newer: ordered[index + 1] };
}
