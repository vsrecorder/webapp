import { OfficialEventType } from "@app/types/official_event";
import { cityleagueLeagueTitle } from "@app/utils/cityleagueRank";

/*
 * 開催日ページでリーグ区分ごとの開催数を数える。
 *
 * クライアント部品(CityleagueDateEventTabs)から使うので、サーバ側の取得(core-apiserver・バトラボ)を
 * 含む utils/cityleague.ts から切り離してある。あちらから import するとブラウザ向けの
 * バンドルに取得のコードまで入る。
 */

// 開催日ページでリーグ区分ごとの開催数を見せるときの並び順。
// タブ一覧(cityleagueListPrefs.CITYLEAGUE_TABS)と同じオープン→シニア→ジュニア
const LEAGUE_TITLE_ORDER = ["オープン", "シニア", "ジュニア"];

export type CityleagueLeagueCount = {
  leagueTitle: string;
  count: number;
};

// 開催日ページのタブの文字。骨格(dates/[date]/loading.tsx)と実体で同じものを出す
export function cityleagueLeagueCountLabel({ leagueTitle, count }: CityleagueLeagueCount): string {
  return `${leagueTitle} ${count}件`;
}

// リーグ名("オープン") → 上流の league_type。知らない名前は undefined
export function leagueTitleToLeagueType(leagueTitle: string): number | undefined {
  return [1, 2, 3].find((leagueType) => cityleagueLeagueTitle(leagueType) === leagueTitle);
}

// events を league_title でグルーピングし、区分ごとの開催数を返す。
export function countEventsByLeagueTitle(
  events: Pick<OfficialEventType, "league_title">[],
): CityleagueLeagueCount[] {
  const counts = new Map<string, number>();
  for (const event of events) {
    counts.set(event.league_title, (counts.get(event.league_title) ?? 0) + 1);
  }

  const indexOf = (leagueTitle: string) => {
    const index = LEAGUE_TITLE_ORDER.indexOf(leagueTitle);
    return index === -1 ? LEAGUE_TITLE_ORDER.length : index;
  };

  return [...counts.entries()]
    .map(([leagueTitle, count]) => ({ leagueTitle, count }))
    .sort((a, b) => indexOf(a.leagueTitle) - indexOf(b.leagueTitle));
}
