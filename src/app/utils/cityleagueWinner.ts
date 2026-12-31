import { cache } from "react";

import {
  CityleagueResultGetWinnersResponseType,
  CityleagueWinnerType,
} from "@app/types/cityleague_result";
import { OfficialEventType } from "@app/types/official_event";
import { DateWinnerDeck, summarizeDateWinners } from "@app/utils/cityleagueDateShare";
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

// core-apiserver の /cityleague_results/winners が1回に受け付けるイベントIDの数(official_event_ids の上限)
const WINNERS_BY_IDS_MAX = 100;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

// 各イベントの優勝者と、その優勝デッキの呼び名を引く。
// 一覧ハブの各行に「優勝：○○ex(△△型)（□□選手）」を添えるためのもので、
// 店舗名の羅列だったハブに「何のデッキが勝ったか」のテキストを載せる。
//
// デッキの呼び名は個別ページ(入賞カード・冒頭の要約文)と同じ deckDisplayName で決める。
// 2027 シーズン以降の大会はバトラボ(vslab)のデッキ分類の「主デッキ名(型名)」、それ以外と
// 未分類のデッキはカード構成から求めた主なポケモン。以前は一覧だけ主なポケモンで呼んでいたため、
// 個別ページの「ドラパルトex(カーストボム型)」が一覧では「ドラパルトex」になるなど食い違っていた。
//
// 優勝者は core-apiserver の /cityleague_results/winners?official_event_ids=… で、1位だけを1回で受け取る。
// 以前はイベントごとに入賞者つきの結果(getCityleagueResultByOfficialEventId)を引いていて、大会ページ1枚で
// 関連リンクの7回ほど、シティリーグのトップでは最新100大会の100回の往復と、入賞者全員ぶんの読み込みになっていた。
// 2026-12-30 に AI クローラが大会ページへ集中したとき、webapp のワーカーが落ちて接続が切れた。
//
// ID は重複を除いて昇順に並べる。同じ大会の組み合わせなら並び順が違っても同じ URL になり、キャッシュに当たる。
// 取れなかったとき(core-apiserver の無応答・この指定が入る前の 400)は、優勝者の無い一覧として空を返す。
// 分類が取れなかったとき(バトラボの無応答・索引への取り込み待ち)は主なポケモンで呼ぶ。
export async function getCityleagueWinners(
  events: OfficialEventType[],
): Promise<Record<number, CityleagueWinnerType>> {
  const ids = [...new Set(events.map((event) => event.id))].sort((a, b) => a - b);
  if (ids.length === 0) return {};

  const responses = await Promise.all(
    chunk(ids, WINNERS_BY_IDS_MAX).map((part) =>
      getJson<CityleagueResultGetWinnersResponseType>(
        `/api/v1beta/cityleague_results/winners?official_event_ids=${part.join(",")}`,
        // 結果は取り込みの途中で増えるので、個別ページの結果(getCityleagueResultByOfficialEventId)と同じ長さで持つ
        LIST_REVALIDATE_SECONDS,
      ).catch(() => null),
    ),
  );

  const winners: { eventId: number; playerName: string; deckCode: string; hasArchetype: boolean }[] = [];
  const seen = new Set<number>();

  for (const response of responses) {
    // 形の違う応答は、優勝者が無いものとして扱う
    const rows = Array.isArray(response?.winners) ? response.winners : [];

    for (const row of rows) {
      // 同じ大会に1位が2行あっても(取り込みの不整合)、先頭の1人だけを使う
      if (seen.has(row.official_event_id)) continue;
      seen.add(row.official_event_id);

      winners.push({
        eventId: row.official_event_id,
        playerName: row.player_name,
        deckCode: row.deck_code,
        hasArchetype: isDeckArchetypeSeason(row.cityleague_schedule_id),
      });
    }
  }

  if (winners.length === 0) return {};

  // 分類が付くのは 2027 シーズン以降の大会だけ。それより前のデッキコードは照会しない
  const archetypeCodes = winners
    .filter(({ hasArchetype, deckCode }) => hasArchetype && !!deckCode)
    .map(({ deckCode }) => deckCode);

  const [summaries, archetypes] = await Promise.all([
    getDeckSummaries(winners.map(({ deckCode }) => deckCode)),
    archetypeCodes.length > 0
      ? getDeckArchetypesByCodes(archetypeCodes).catch((): DeckArchetypeMap => ({}))
      : Promise.resolve<DeckArchetypeMap>({}),
  ]);

  const byEventId: Record<number, CityleagueWinnerType> = {};

  for (const { eventId, playerName, deckCode, hasArchetype } of winners) {
    byEventId[eventId] = {
      playerName,
      deckName: deckDisplayName(hasArchetype ? archetypes[deckCode] : undefined, summaries[deckCode]),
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
 * getCityleagueWinners と同じ core-apiserver の /cityleague_results/winners を、期間で引く。
 * まとめは数百件の大会が並ぶので、ID を並べる代わりに期間の1位を1回で受け取る。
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
