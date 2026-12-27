import { formatChampionsleagueWinner } from "@app/components/organisms/Championsleague/ChampionsleagueResultByLeague";

import { ChampionsleagueEventResultType } from "@app/types/championsleague_result";
import { ChampionsleagueScheduleType } from "@app/types/championsleague_schedule";
import { DeckArchetypeMap } from "@app/types/deck_archetype";
import { DeckSummaryType } from "@app/types/deckcard";

import {
  championsleagueHubHints,
  ChampionsleagueLeagueGroup,
  championsleagueLeagueTitle,
  getChampionsleagueResultsByScheduleId,
  getChampionsleagueScheduleSummaries,
  getOfficialEventsByIds,
  groupEventsByLeagueType,
} from "@app/utils/championsleague";
import { getChampionsleagueDeckArchetypes } from "@app/utils/championsleagueArchetypeServer";
import { formatTermRange } from "@app/utils/cityleague";
import { CityleagueHubHint } from "@app/utils/cityleagueHubSkeletonHint";
import { mapWithConcurrency } from "@app/utils/concurrency";
import { deckDisplayName } from "@app/utils/deckArchetype";
import { getDeckSummaries } from "@app/utils/deckSummaryServer";

// 区分の一覧。並びはマスター → シニア → ジュニア → オープン、区分の中は開催日の古い順。
type LeagueGroups = ChampionsleagueLeagueGroup<ChampionsleagueEventResultType>[];

// 代表として最上位の区分(マスター)の優勝を1件だけ載せる。説明文は全区分ぶんを並べるには短い。
// 1日目/2日目に分かれた区分では最終日を採る(大会の優勝として通りが良いのは最終日)。
function findHeadline(leagueGroups: LeagueGroups): ChampionsleagueEventResultType | undefined {
  return leagueGroups
    .map((group) =>
      [...group.events]
        .reverse()
        .find((eventResult) => eventResult.results.some((result) => result.rank === 1)),
    )
    .find((eventResult) => eventResult !== undefined);
}

// 題名に載せる、代表の優勝デッキ(要約文と同じ 1 件)。区分名とデッキの呼び名を返す。
// 優勝がまだ無ければ null、デッキを呼べなければ deckName は空文字
export function championsleagueHeadlineWinner(
  leagueGroups: LeagueGroups,
  deckSummaries: Record<string, DeckSummaryType>,
  deckArchetypes: DeckArchetypeMap,
): { leagueTitle: string; deckName: string } | null {
  const headline = findHeadline(leagueGroups);
  const winner = headline?.results.find((result) => result.rank === 1);
  if (!headline || !winner) return null;

  return {
    leagueTitle: championsleagueLeagueTitle(headline.league_type),
    deckName: deckDisplayName(deckArchetypes[winner.deck_code], deckSummaries[winner.deck_code]),
  };
}

// 大会ページの要約文(本文と検索結果の説明文で同じものを使う)
export function championsleagueDescription(
  schedule: ChampionsleagueScheduleType,
  leagueGroups: LeagueGroups,
  deckSummaries: Record<string, DeckSummaryType>,
  deckArchetypes: DeckArchetypeMap,
): string {
  const leagueTitles = leagueGroups
    .map((group) => championsleagueLeagueTitle(group.leagueType))
    .filter((title) => title !== "");

  const headline = findHeadline(leagueGroups);
  const winner = headline?.results.find((result) => result.rank === 1);
  const winnerText =
    winner && headline
      ? `${championsleagueLeagueTitle(headline.league_type)}リーグの優勝は` +
        `${formatChampionsleagueWinner(winner, deckSummaries, deckArchetypes)}。`
      : "";

  return (
    `${formatTermRange(schedule)}に開催された${schedule.title.trim()}の結果です。${winnerText}` +
    `${leagueTitles.length > 0 ? `${leagueTitles.join("・")}の各リーグについて、` : ""}` +
    `優勝からベスト16までの入賞者のデッキコードとカードリストをリーグ区分ごとに掲載しています。`
  );
}

// 一覧に並ぶ大会のぶんを一度に引くので、受け側へ寄せすぎない。2027 シーズン以降の大会で引く
// デッキ分類は、vslab 側で 1 秒に 2 回の枠に入っている(championsleagueArchetypeServer)
const CONCURRENCY = 2;

async function getDescription(schedule: ChampionsleagueScheduleType): Promise<string | null> {
  const result = await getChampionsleagueResultsByScheduleId(schedule.id);
  if (!result) return null;

  const leagueGroups = groupEventsByLeagueType(result.event_results);
  // 要約文に載るのは代表の優勝デッキだけなので、そのぶんだけ引く
  const headline = findHeadline(leagueGroups);
  const winner = headline?.results.find((entry) => entry.rank === 1);
  if (!headline || !winner) return championsleagueDescription(schedule, leagueGroups, {}, {});

  const [deckSummaries, officialEvents] = await Promise.all([
    getDeckSummaries([winner.deck_code]),
    getOfficialEventsByIds([headline.official_event_id]),
  ]);
  const deckArchetypes = await getChampionsleagueDeckArchetypes(
    schedule.id,
    [headline],
    officialEvents,
    { winnersOnly: true },
  );

  return championsleagueDescription(schedule, leagueGroups, deckSummaries, deckArchetypes);
}

/*
 * 大会ページの要約文を、大会ID → 文の形で返す。大会ページへのリンクを持つ画面が、骨格の行数を
 * 合わせるために使う。優勝者とデッキの名前の長さで行数が変わり、ほかからは決まらない。
 * 見た目を寄せるためだけのものなので、取れなかった大会は入れない。
 */
export async function getChampionsleagueDescriptions(
  schedules: ChampionsleagueScheduleType[],
): Promise<Record<string, string>> {
  const descriptions = await mapWithConcurrency(schedules, CONCURRENCY, (schedule) =>
    getDescription(schedule).catch(() => null),
  );

  return Object.fromEntries(
    schedules.flatMap((schedule, index) => {
      const description = descriptions[index];
      return description ? [[schedule.id, description]] : [];
    }),
  );
}

// 大会ページを URL から直接開いたときの骨格の手がかり(hintForDirectOpen)
export async function getChampionsleagueHint(id: string): Promise<CityleagueHubHint | undefined> {
  const summaries = await getChampionsleagueScheduleSummaries();
  const summary = summaries.find(({ schedule }) => schedule.id === id);
  if (!summary) return undefined;

  const [hint] = Object.values(championsleagueHubHints([summary]));
  const descriptions = await getChampionsleagueDescriptions([summary.schedule]);

  return { ...hint, description: descriptions[id] };
}
