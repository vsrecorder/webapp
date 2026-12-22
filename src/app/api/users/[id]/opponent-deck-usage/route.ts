import { NextResponse, NextRequest } from "next/server";

import { auth } from "@app/auth";

import { OpponentDeckUsageStatType } from "@app/types/opponent_deck_usage_stat";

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
    const deckId = searchParams.get("deck_id") ?? "";
    // 不戦勝・不戦敗を集計から外すかどうか(未指定なら上流の既定＝含める)
    const excludeDefaultMatches = searchParams.get("exclude_default_matches") ?? "";
    // 対戦ごとの勝敗(match_results)を含めるか(連勝の数え上げに使う)
    const withMatchResults = searchParams.get("with_match_results") ?? "";

    const queryParams = new URLSearchParams();
    if (week) queryParams.set("week", week);
    if (yearMonth) queryParams.set("year_month", yearMonth);
    if (year) queryParams.set("year", year);
    if (environmentId) queryParams.set("environment_id", environmentId);
    if (season) queryParams.set("season", season);
    if (standardRegulationId)
      queryParams.set("standard_regulation_id", standardRegulationId);
    if (regulationId) queryParams.set("regulation_id", regulationId);
    if (deckId) queryParams.set("deck_id", deckId);
    if (excludeDefaultMatches)
      queryParams.set("exclude_default_matches", excludeDefaultMatches);
    if (withMatchResults) queryParams.set("with_match_results", withMatchResults);

    const stat = await fetchUpstream<OpponentDeckUsageStatType>(
      upstreamUrl`/api/v1beta/users/${id}/opponent_deck_usage?${queryParams}`,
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
