import { NextResponse, NextRequest } from "next/server";

import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";

import { normalizeDeckUsageGrouping } from "@app/utils/deckUsageGrouping";
import { getPokemonSpriteNames } from "@app/utils/pokemonSpriteNamesServer";
import { nameWeeklyDeckUsageSprites } from "@app/utils/weeklyDeckUsageUpstream";

import {
  WeeklyDeckUsageGroupingType,
  WeeklyDeckUsageStatType,
} from "@app/types/weekly_deck_usage_stat";

// プラットフォーム全体の週次デッキ使用率を取得する公開 proxy。
// 非会員も閲覧できる環境レポートのため、auth() は呼ばず Authorization ヘッダなしで core-api を叩く。
async function getWeeklyDeckUsage(
  week: string,
  grouping: WeeklyDeckUsageGroupingType,
): Promise<WeeklyDeckUsageStatType> {
  const query = new URLSearchParams();
  if (week) query.set("week", week);
  query.set("grouping", grouping);

  return await fetchUpstream<WeeklyDeckUsageStatType>(
    upstreamUrl`/api/v1beta/deck_meta/weekly_usage?${query}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    },
  );
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const week = searchParams.get("week") ?? "";
    // core-api は未知の値を 400 にするため、受け付ける値へ寄せてから渡す。
    const grouping = normalizeDeckUsageGrouping(searchParams.get("grouping"));

    // スプライトのポケモン名(画像の alt 用)も添える。ページの最初の描画(サーバ側)と同じ形にして、
    // 週を切り替えたあとも alt が ID に戻らないようにする。名前の一覧は Data Cache にあり、
    // 取れなければ名前なしで返る
    const [usage, names] = await Promise.all([
      getWeeklyDeckUsage(week, grouping),
      getPokemonSpriteNames(),
    ]);

    return NextResponse.json(
      Array.isArray(usage?.decks) ? nameWeeklyDeckUsageSprites(usage, names) : usage,
      { status: 200 },
    );
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
