import { cache } from "react";

import {
  CityleagueResultGetWinnersResponseType,
  CityleagueWinnerType,
} from "@app/types/cityleague_result";
import { OfficialEventType } from "@app/types/official_event";
import { getCityleagueResultByOfficialEventId } from "@app/utils/cityleague";
import { DateWinnerDeck, summarizeDateWinners } from "@app/utils/cityleagueDateShare";
import { mapWithConcurrency } from "@app/utils/concurrency";
import { getJson, LIST_REVALIDATE_SECONDS } from "@app/utils/coreApi";
import { toJSTDateString } from "@app/utils/date";
import { DeckArchetypeMap, DeckArchetypeType } from "@app/types/deck_archetype";
import {
  cityleagueTermHasWinners,
  deckDisplayName,
  isDeckArchetypeSeason,
} from "@app/utils/deckArchetype";
import { getDeckArchetypesByCodes } from "@app/utils/deckArchetypeServer";
import { getDeckSummaries } from "@app/utils/deckSummaryServer";

// core-apiserver への同時要求数。1件は DB 参照だけで軽い。
const RESULT_CONCURRENCY = 10;

// 各イベントの優勝者と、その優勝デッキの呼び名を引く。
// 一覧ハブの各行に「優勝：○○ex(△△型)（□□選手）」を添えるためのもので、
// 店舗名の羅列だったハブに「何のデッキが勝ったか」のテキストを載せる。
//
// デッキの呼び名は個別ページ(入賞カード・冒頭の要約文)と同じ deckDisplayName で決める。
// 2027 シーズン以降の大会はバトラボ(vslab)のデッキ分類の「主デッキ名(型名)」、それ以外と
// 未分類のデッキはカード構成から求めた主なポケモン。以前は一覧だけ主なポケモンで呼んでいたため、
// 個別ページの「ドラパルトex(カーストボム型)」が一覧では「ドラパルトex」になるなど食い違っていた。
//
// 結果は個別ページと同じ取得関数(24時間キャッシュ)で引くため、個別ページ側と二重には取りに行かない。
// イベント単位の取得失敗はそのイベントを省くに留め、全体は落とさない。分類が取れなかったとき
// (バトラボの無応答・索引への取り込み待ち)は主なポケモンで呼ぶ。
export async function getCityleagueWinners(
  events: OfficialEventType[],
): Promise<Record<number, CityleagueWinnerType>> {
  const results = await mapWithConcurrency(events, RESULT_CONCURRENCY, (event) =>
    getCityleagueResultByOfficialEventId(event.id).catch(() => null),
  );

  const winners = events.flatMap((event, index) => {
    const result = results[index];
    const winner = result?.results.find((entry) => entry.rank === 1);
    return winner
      ? [
          {
            eventId: event.id,
            winner,
            hasArchetype: isDeckArchetypeSeason(result?.cityleague_schedule_id),
          },
        ]
      : [];
  });

  // 分類が付くのは 2027 シーズン以降の大会だけ。それより前のデッキコードは照会しない
  const archetypeCodes = winners
    .filter(({ hasArchetype, winner }) => hasArchetype && !!winner.deck_code)
    .map(({ winner }) => winner.deck_code);

  const [summaries, archetypes] = await Promise.all([
    getDeckSummaries(winners.map(({ winner }) => winner.deck_code)),
    archetypeCodes.length > 0
      ? getDeckArchetypesByCodes(archetypeCodes).catch((): DeckArchetypeMap => ({}))
      : Promise.resolve<DeckArchetypeMap>({}),
  ]);

  const byEventId: Record<number, CityleagueWinnerType> = {};

  for (const { eventId, winner, hasArchetype } of winners) {
    byEventId[eventId] = {
      playerName: winner.player_name,
      deckName: deckDisplayName(
        hasArchetype ? archetypes[winner.deck_code] : undefined,
        summaries[winner.deck_code],
      ),
    };
  }

  return byEventId;
}

// 期間(開催月・シーズン・環境)の優勝者。まとめページの各行と説明文に使う
export type CityleagueTermWinners = {
  // イベントIDごとの優勝者
  byEventId: Record<number, CityleagueWinnerType>;
  // 優勝デッキを主デッキ(型は束ねる)ごとに数えたもの。多い順。分類の付かないシーズンでは空
  decks: DateWinnerDeck[];
};

const NO_TERM_WINNERS: CityleagueTermWinners = { byEventId: {}, decks: [] };

/*
 * 期間内の大会の優勝者と、その優勝デッキの呼び名を引く。
 * 開催月・シーズン・環境のまとめ(数百件の大会が並ぶ)の各行に「優勝：…」を添えるためのもの。
 *
 * getCityleagueWinners は大会ごとに入賞者(16人ぶん)を引くので、数百件のまとめには使えない。
 * こちらは core-apiserver の /cityleague_results/winners で、期間の1位だけを1回で受け取る。
 *
 * デッキの呼び名は、バトラボ(vslab)の分類で付ける(100 件ずつの一括照会)。分類が付くのは
 * 2027 シーズン以降の大会だけなので、それより前の期間・大会には優勝の行そのものを出さない。
 * 呼び名を出すにはカード内訳を1デッキずつ deckcard-api から取るしかなく(1ページで数百回)、
 * 選手名だけの行を足すと、いちばん大きいまとめ(694 大会・HTML 1.5MB)が Googlebot の読む上限(2MB)に
 * 近づくわりに、検索で読まれる中身が増えないため。
 * 分類の付くシーズンで分類が取れなかった大会(バトラボの無応答・索引への取り込み待ち・未分類)は、
 * 行の高さをそろえるために選手名だけで出す。
 *
 * 取れなければ空を返す。優勝の行は本文の付随物なので、ここが落ちてもまとめ自体はこれまでどおり出す
 * (core-apiserver にこの API が入る前の 404 も、ここで空になる)。
 *
 * 引数は "YYYY-MM-DD"(JST の暦日)。React の cache は引数を同一性で比べるので、文字列で受けて
 * 説明文用の取得(generateMetadata)と本文用の取得を1回にまとめる。
 */
const fetchCityleagueWinnersInTerm = cache(async function fetchCityleagueWinnersInTerm(
  fromDate: string,
  toDate: string,
): Promise<CityleagueTermWinners> {
  const response = await getJson<CityleagueResultGetWinnersResponseType>(
    `/api/v1beta/cityleague_results/winners?from_date=${fromDate}&to_date=${toDate}`,
    // 期間内の大会は後から増えるので、大会の一覧(getCityleagueEventsInTerm)と同じ長さで持つ
    LIST_REVALIDATE_SECONDS,
  ).catch(() => null);

  // 形の違う応答は、優勝者が無いものとして扱う
  const allRows = Array.isArray(response?.winners) ? response.winners : [];

  // 期間が分類の付く前のシーズンにまたがっていても、そちらの大会は載せない
  const rows = allRows.filter((row) => isDeckArchetypeSeason(row.cityleague_schedule_id));
  if (rows.length === 0) return NO_TERM_WINNERS;

  const archetypeCodes = rows.filter((row) => !!row.deck_code).map((row) => row.deck_code);

  const archetypes =
    archetypeCodes.length > 0
      ? await getDeckArchetypesByCodes(archetypeCodes).catch((): DeckArchetypeMap => ({}))
      : {};

  const byEventId: Record<number, CityleagueWinnerType> = {};
  const winnerArchetypes: (DeckArchetypeType | undefined)[] = [];

  for (const row of rows) {
    // 同じ大会に1位が2行あっても(取り込みの不整合)、先頭の1人だけを使う
    if (byEventId[row.official_event_id]) continue;

    const archetype = archetypes[row.deck_code];
    const deckName = deckDisplayName(archetype, undefined);

    // 選手名もデッキの呼び名も無い行は出すものが無い
    if (!row.player_name && !deckName) continue;

    byEventId[row.official_event_id] = { playerName: row.player_name, deckName };
    winnerArchetypes.push(archetype);
  }

  return { byEventId, decks: summarizeDateWinners(winnerArchetypes, Infinity) };
});

export function getCityleagueWinnersInTerm(
  fromDate: Date | string,
  toDate: Date | string,
): Promise<CityleagueTermWinners> {
  const to = toJSTDateString(toDate);

  // 分類が付く前に終わった期間は、引きに行かない
  if (!cityleagueTermHasWinners(to)) return Promise.resolve(NO_TERM_WINNERS);

  return fetchCityleagueWinnersInTerm(toJSTDateString(fromDate), to);
}

// 説明文に入れる、優勝の多いデッキの数。検索結果の説明文は 120 字ほどで切れるので 3 つまで
const TERM_WINNER_DECKS_IN_SENTENCE = 3;

// 期間の説明文(meta description)に足す1文。「優勝が多いデッキはドラパルトex（62回）、…。」。
// 分類の付かない期間(decks が空)では空文字
export function termWinnerDecksSentence(decks: DateWinnerDeck[]): string {
  const top = decks.slice(0, TERM_WINNER_DECKS_IN_SENTENCE);
  if (top.length === 0) return "";

  return `優勝が多いデッキは${top.map((deck) => `${deck.name}（${deck.wins}回）`).join("、")}。`;
}
