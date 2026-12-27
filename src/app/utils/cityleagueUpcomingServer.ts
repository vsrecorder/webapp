import { cache } from "react";

import { OfficialEventType } from "@app/types/official_event";
import { getAllCityleagueEventRefs, getOfficialEventsByTerm } from "@app/utils/cityleague";
import { shiftDateString } from "@app/utils/cityleagueListPage";
import {
  CITYLEAGUE_PENDING_DAYS,
  CITYLEAGUE_UPCOMING_LIST_DAYS,
} from "@app/utils/cityleagueUpcoming";
import { toJSTDateString, todayJSTDateString } from "@app/utils/date";

/*
 * 結果がまだ載っていないシティリーグ(個別ページが開催情報になる大会)のうち、一覧とサイトマップに
 * 載せるもの。個別ページを出し始める日(開催日の CITYLEAGUE_PENDING_DAYS 日後までさかのぼる)から、
 * CITYLEAGUE_UPCOMING_LIST_DAYS 日先まで。開催日の早い順、同じ日は ID 順。
 *
 * 公式の予定の一覧から、結果が載っている大会(結果の一覧に並ぶもの)を除く。結果は届いたが
 * デッキ分類待ちで出していない大会は、結果の一覧にもまだ無いので、こちらに残る(個別ページは「結果待ち」)。
 *
 * 開催予定の一覧とサイトマップが使う。1 回の表示の中では一度だけ組み立てる。
 */
export const getPendingCityleagueEvents = cache(async (): Promise<OfficialEventType[]> => {
  const today = todayJSTDateString();

  const [scheduled, eventRefs] = await Promise.all([
    getOfficialEventsByTerm(
      shiftDateString(today, -CITYLEAGUE_PENDING_DAYS),
      shiftDateString(today, CITYLEAGUE_UPCOMING_LIST_DAYS),
    ),
    getAllCityleagueEventRefs(),
  ]);

  const idsWithResults = new Set(eventRefs.map((ref) => ref.id));

  return scheduled
    .filter((event) => !idsWithResults.has(event.id))
    .sort(
      (a, b) =>
        toJSTDateString(a.date).localeCompare(toJSTDateString(b.date)) || a.id - b.id,
    );
});

// 今日以降に開催される、結果がまだ載っていないシティリーグ(開催予定の一覧に並べるもの)
export async function getScheduledCityleagueEvents(): Promise<OfficialEventType[]> {
  const today = todayJSTDateString();

  return (await getPendingCityleagueEvents()).filter(
    (event) => toJSTDateString(event.date) >= today,
  );
}
