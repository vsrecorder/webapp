/*
 * 大型大会の区分ページ(マスターリーグなど)に出すもののうち、入賞カードより上と節の形を決めるもの。
 *
 * 実体(ChampionsleagueResultByLeague)はこれを描き、骨格(loading.tsx)も同じものを受け取れば
 * 同じ形になる。会場名・要約文・大会の数(1日目大会と2日目大会)・入賞の人数は区分ごとに違い、
 * 何も知らないと見出しのカードの高さが 40px 近くずれる。
 */
export type ChampionsleagueLeagueView = {
  scheduleTitle: string;
  // 「マスターリーグ」など
  leagueName: string;
  // 会期
  term: string;
  venue?: string;
  resultCount: number;
  deckCodeCount: number;
  summary: string;
  // 開催日の古い順
  events: ChampionsleagueLeagueEventView[];
};

export type ChampionsleagueLeagueEventView = {
  officialEventId: number;
  heading: string;
  // 同じ区分に大会が複数あるときの呼び名(「1日目大会」など)。1つだけなら null
  label: string | null;
  dateText: string;
  // 入賞の順位(並びは入賞カードと同じ)
  ranks: number[];
};

const viewByHref = new Map<string, ChampionsleagueLeagueView>();

/*
 * 区分ページへのリンクを持つ画面が、リンク先のことを覚えておく。読むのは loading.tsx。
 * 見た目を寄せるためだけのものなので、永続化はしない(画面を開いているあいだだけ)。
 */
export function rememberChampionsleagueLeague(href: string, view: ChampionsleagueLeagueView): void {
  if (typeof window === "undefined") return;

  viewByHref.set(href, view);
}

export function championsleagueLeagueSkeletonHint(
  href: string | null,
): ChampionsleagueLeagueView | undefined {
  return viewByHref.get(href ?? "");
}
