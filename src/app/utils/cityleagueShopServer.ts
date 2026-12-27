import { cache } from "react";

import { CityleagueWinnerType } from "@app/types/cityleague_result";
import { OfficialEventType } from "@app/types/official_event";
import { DateWinnerDeck, summarizeDateWinners } from "@app/utils/cityleagueDateShare";
import {
  CityleagueShopDetailResponseType,
  CityleagueShopEventType,
  CityleagueShopsResponseType,
  CityleagueShopType,
  classifiedCityleagueShopEvents,
  cityleagueShopWinners,
  toCityleagueShop,
} from "@app/utils/cityleagueShop";
import { getScheduledCityleagueEvents } from "@app/utils/cityleagueUpcomingServer";
import { getJson, LIST_REVALIDATE_SECONDS } from "@app/utils/coreApi";
import { toJSTDateString } from "@app/utils/date";
import { DeckArchetypeMap } from "@app/types/deck_archetype";
import { deckDisplayName } from "@app/utils/deckArchetype";
import { getDeckArchetypesByCodes } from "@app/utils/deckArchetypeServer";

/*
 * 店舗(会場)ごとのシティリーグ結果の取得。
 *
 * 店舗の一覧も、店舗ごとの大会も、core-apiserver が全期間を畳んで返す
 * (/cityleague_results/shops と /cityleague_results/shops/:shop_id)。結果は後から増えるので、
 * 大会の一覧(getCityleagueEventsInTerm)と同じ長さで持つ。
 */

/*
 * 結果のあるシティリーグを開催した店舗の一覧。都道府県順・大会の多い順。
 *
 * 索引・サイトマップ・店舗ごとのページ(同じ都道府県のほかの店舗)・開催前の大会のページ(店舗のページが
 * あるかの判定)が使う。1 回の表示の中では一度だけ取る。
 * 取れなければ例外(索引は 500 を返してクローラに再訪させる)。付随物として使う側は catch する。
 */
export const getCityleagueShops = cache(async (): Promise<CityleagueShopType[]> => {
  const response = await getJson<CityleagueShopsResponseType>(
    "/api/v1beta/cityleague_results/shops",
    LIST_REVALIDATE_SECONDS,
  );

  // 形の違う応答は、店舗が無いものとして扱う
  return Array.isArray(response?.shops) ? response.shops.map(toCityleagueShop) : [];
});

export type CityleagueShopDetail = {
  shop: CityleagueShopType;
  // 開催日の新しい順
  events: CityleagueShopEventType[];
};

/*
 * 店舗と、その店舗で開催された結果のある大会(優勝者つき)。
 * 店舗が無い・結果のある大会が無いときは null(ページは 404)。
 *
 * 説明文(generateMetadata)と本文で 2 回呼ばれるので、1 回の表示の中では一度だけ取る。
 */
export const getCityleagueShop = cache(
  async (shopId: number): Promise<CityleagueShopDetail | null> => {
    const response = await getJson<CityleagueShopDetailResponseType>(
      `/api/v1beta/cityleague_results/shops/${shopId}`,
      LIST_REVALIDATE_SECONDS,
    );

    if (!response?.shop || !Array.isArray(response.events) || response.events.length === 0) {
      return null;
    }

    return { shop: toCityleagueShop(response.shop), events: response.events };
  },
);

export type CityleagueShopWinners = {
  // 大会 ID ごとの優勝者
  byEventId: Record<number, CityleagueWinnerType>;
  // 優勝デッキを主デッキ(型は束ねる)ごとに数えたもの。多い順
  decks: DateWinnerDeck[];
  // デッキの種類が分かった大会の数(decks の合計が、何大会ぶんの話か)
  classifiedEvents: number;
};

/*
 * 大会の行に添える優勝者と、優勝の多いデッキ。
 *
 * デッキの呼び名はバトラボ(vslab)の分類で付ける(100 件ずつの一括照会)。分類が付くのは 2027 シーズン
 * 以降の大会だけで、それより前の大会は選手名だけにする(呼び名を出すにはカード内訳を 1 デッキずつ
 * deckcard-api から取るしかなく、多い店舗では 1 ページで 100 回を超える。期間のまとめ
 * (utils/cityleagueWinner の getCityleagueWinnersInTerm)と同じ判断)。
 *
 * 分類が取れなくても(バトラボの無応答・索引への取り込み待ち)、選手名だけで出す。ここが落ちても
 * ページ自体は出す。
 */
export const getCityleagueShopWinners = cache(
  async (events: CityleagueShopEventType[]): Promise<CityleagueShopWinners> => {
    const classified = classifiedCityleagueShopEvents(events);

    const archetypes: DeckArchetypeMap =
      classified.length > 0
        ? await getDeckArchetypesByCodes(classified.map((event) => event.deck_code)).catch(
            (): DeckArchetypeMap => ({}),
          )
        : {};

    const deckNames: Record<string, string> = {};
    for (const event of classified) {
      const name = deckDisplayName(archetypes[event.deck_code], undefined);
      if (name) deckNames[event.deck_code] = name;
    }

    const winnerArchetypes = classified
      .map((event) => archetypes[event.deck_code])
      .filter((archetype) => !!archetype?.label && !!archetype.archetypeName);

    return {
      byEventId: cityleagueShopWinners(events, deckNames),
      decks: summarizeDateWinners(winnerArchetypes, Infinity),
      classifiedEvents: winnerArchetypes.length,
    };
  },
);

/*
 * その店舗で、これから開催されるシティリーグ(結果がまだ載っていないもの)。開催日の早い順。
 *
 * 開催予定の一覧(/cityleague_results/upcoming)と同じ取得から店舗で絞る(5 週間先まで)。
 * 付随物なので、取れなければ空にする。
 */
export async function getScheduledCityleagueEventsOfShop(
  shopId: number,
): Promise<OfficialEventType[]> {
  const scheduled = await getScheduledCityleagueEvents().catch((): OfficialEventType[] => []);

  return scheduled
    .filter((event) => event.shop_id === shopId)
    .sort(
      (a, b) => toJSTDateString(a.date).localeCompare(toJSTDateString(b.date)) || a.id - b.id,
    );
}
