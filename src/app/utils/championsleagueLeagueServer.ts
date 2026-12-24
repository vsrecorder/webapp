import {
  buildChampionsleagueLeagueView,
  findHeadlineEvents,
} from "@app/components/organisms/Championsleague/ChampionsleagueResultByLeague";

import { ChampionsleagueEventResultType } from "@app/types/championsleague_result";
import { ChampionsleagueScheduleType } from "@app/types/championsleague_schedule";
import { OfficialEventType } from "@app/types/official_event";

import {
  getChampionsleagueResultsByScheduleId,
  getChampionsleagueScheduleById,
  getOfficialEventsByIds,
  groupEventsByLeagueType,
  leagueTypeFromSlug,
} from "@app/utils/championsleague";
import { getChampionsleagueDeckArchetypes } from "@app/utils/championsleagueArchetypeServer";
import { ChampionsleagueLeagueView } from "@app/utils/championsleagueLeagueSkeletonHint";
import { getDeckSummaries } from "@app/utils/deckSummaryServer";

/*
 * 大型大会の区分ページの骨格の手がかり(入賞カード以外に出すもの)を、サーバで作る。
 *
 * 要約文に載るのは優勝者とそのデッキだけなので、カード内訳は優勝のぶんしか引かない
 * (入賞の全員ぶんを待つページ本体より、ずっと早く揃う)。
 */

// 要約文に載る優勝デッキのコード
function headlineDeckCodes(
  schedule: ChampionsleagueScheduleType,
  eventResults: ChampionsleagueEventResultType[],
  officialEvents: Record<number, OfficialEventType>,
): string[] {
  return findHeadlineEvents(schedule, eventResults, officialEvents).flatMap(({ eventResult }) =>
    eventResult.results.filter((result) => result.rank === 1).map((result) => result.deck_code),
  );
}

/*
 * 区分ページを URL から直接開いたときの手がかり(hintForDirectOpen)。
 * 取得はページ本体(と generateMetadata)と同じ URL・同じ照会なので、上流への問い合わせは増えない。
 */
export async function getChampionsleagueLeagueView(
  id: string,
  league: string,
): Promise<ChampionsleagueLeagueView | undefined> {
  const leagueType = leagueTypeFromSlug(league);
  if (leagueType === null) return undefined;

  const [schedule, result] = await Promise.all([
    getChampionsleagueScheduleById(id),
    getChampionsleagueResultsByScheduleId(id, leagueType),
  ]);
  if (!schedule || !result) return undefined;

  // ページ本体と同じく、開催順(古い順)に並べる
  const eventResults = [...result.event_results].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );
  const officialEvents = await getOfficialEventsByIds(
    eventResults.map((eventResult) => eventResult.official_event_id),
  );
  const [deckSummaries, deckArchetypes] = await Promise.all([
    getDeckSummaries(headlineDeckCodes(schedule, eventResults, officialEvents)),
    getChampionsleagueDeckArchetypes(schedule.id, eventResults, officialEvents),
  ]);

  return buildChampionsleagueLeagueView(
    schedule,
    leagueType,
    eventResults,
    officialEvents,
    deckSummaries,
    deckArchetypes,
  );
}

/*
 * 大会のすべての区分ページの手がかりを、区分ページのパス → 手がかり の形で返す。
 * 区分ページへのリンクを持つ画面(大会ページ・区分ページの「他のリーグ区分」)が使う。
 * 取得は大会ページ本体と同じ照会にそろえてある(デッキの種類は優勝のぶんだけ)。
 */
export async function getChampionsleagueLeagueViews(
  schedule: ChampionsleagueScheduleType,
): Promise<Record<string, ChampionsleagueLeagueView>> {
  const result = await getChampionsleagueResultsByScheduleId(schedule.id);
  if (!result) return {};

  const eventResults = result.event_results;
  const officialEvents = await getOfficialEventsByIds(
    eventResults.map((eventResult) => eventResult.official_event_id),
  );
  // 区分の中は開催日の古い順
  const groups = groupEventsByLeagueType(eventResults).filter((group) => group.slug !== "");

  const [deckSummaries, deckArchetypes] = await Promise.all([
    getDeckSummaries(
      groups.flatMap((group) => headlineDeckCodes(schedule, group.events, officialEvents)),
    ),
    getChampionsleagueDeckArchetypes(schedule.id, eventResults, officialEvents, {
      winnersOnly: true,
    }),
  ]);

  return Object.fromEntries(
    groups.map((group) => [
      `/cityleague_results/championsleagues/${schedule.id}/${group.slug}`,
      buildChampionsleagueLeagueView(
        schedule,
        group.leagueType,
        group.events,
        officialEvents,
        deckSummaries,
        deckArchetypes,
      ),
    ]),
  );
}
