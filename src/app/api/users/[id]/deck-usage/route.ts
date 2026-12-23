import { NextResponse, NextRequest } from "next/server";

import { auth } from "@app/auth";

import { DeckUsageStatType } from "@app/types/deck_usage_stat";

import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const token = signUpstreamToken(session.user.id);

  try {
    const { id } = await params;
    // 他人のIDを指定されてもバックエンドが403で弾くが、無駄な往復を避けるため手前で弾く。
    if (session.user.id !== id) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const week = searchParams.get("week") ?? "";
    const yearMonth = searchParams.get("year_month") ?? "";
    // 暦年(YYYY)。年のバトルレポートが使う
    const year = searchParams.get("year") ?? "";
    const environmentId = searchParams.get("environment_id") ?? "";
    const season = searchParams.get("season") ?? "";
    const standardRegulationId = searchParams.get("standard_regulation_id") ?? "";
    const regulationId = searchParams.get("regulation_id") ?? "";
    const allTime = searchParams.get("all_time") ?? "";
    // 不戦勝・不戦敗を集計から外すかどうか(未指定なら上流の既定＝含める)
    const excludeDefaultMatches = searchParams.get("exclude_default_matches") ?? "";
    // 同じデッキでも、対戦で使ったスプライトの組み合わせごとに行を分けるかどうか
    // (未指定なら1デッキ1行。同じ deck_id の行が複数返るので、行を並べて見せる画面だけが付ける)
    const splitBySprites = searchParams.get("split_by_sprites") ?? "";

    const queryParams = new URLSearchParams();
    if (week) queryParams.set("week", week);
    if (yearMonth) queryParams.set("year_month", yearMonth);
    if (year) queryParams.set("year", year);
    if (environmentId) queryParams.set("environment_id", environmentId);
    if (season) queryParams.set("season", season);
    if (standardRegulationId)
      queryParams.set("standard_regulation_id", standardRegulationId);
    if (regulationId) queryParams.set("regulation_id", regulationId);
    if (allTime) queryParams.set("all_time", allTime);
    if (excludeDefaultMatches)
      queryParams.set("exclude_default_matches", excludeDefaultMatches);
    if (splitBySprites) queryParams.set("split_by_sprites", splitBySprites);

    const stat = await fetchUpstream<DeckUsageStatType>(
      upstreamUrl`/api/v1beta/users/${id}/deck_usage?${queryParams}`,
      {
        method: "GET",
        headers: {
          Authorization: "Bearer " + token,
          Accept: "application/json",
        },
      },
    );

    return NextResponse.json(stat, { status: 200 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
