import { NextResponse, NextRequest } from "next/server";

import { auth } from "@app/auth";

import {
  UpstreamError,
  fetchUpstream,
  upstreamErrorResponse,
  upstreamUrl,
} from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

import { UserStatHighlightsType } from "@app/types/user_stat_highlights";

/*
 * 暦年の「いちばん」(最長の連勝・いちばん対戦した日)。年のバトルレポートが使う。
 * 上流が古い(この経路を知らない)と 404 が返る。呼び出し側は取れなければそのカードを出さない。
 *
 * 上流の 404 は「無い」の 200(null)にして返す。このパスはブラウザが直接叩くので、404 のまま返すと
 * nginx のアクセスログに利用者の IP で載り、fail2ban の計数に入る
 * (api/usersplayers/cityleague_results/route.ts の冒頭と同じ理由)。
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  // 本人の活動記録そのもので、他人向けの画面は無い。上流も本人以外を弾くが、無駄な往復を避けるため手前で弾く
  if (session.user.id !== id) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const year = searchParams.get("year") ?? "";
  const excludeDefaultMatches = searchParams.get("exclude_default_matches") ?? "";

  const query = new URLSearchParams();
  if (year) query.set("year", year);
  // 不戦勝・不戦敗を数えないかどうか。未指定(=含める)のときは付けない
  if (excludeDefaultMatches) query.set("exclude_default_matches", excludeDefaultMatches);

  try {
    const highlights = await fetchUpstream<UserStatHighlightsType>(
      upstreamUrl`/api/v1beta/users/${id}/stats/highlights?${query}`,
      {
        method: "GET",
        headers: {
          Authorization: "Bearer " + signUpstreamToken(session.user.id),
          Accept: "application/json",
        },
      },
    );
    return NextResponse.json(highlights, { status: 200 });
  } catch (error) {
    if (error instanceof UpstreamError && error.status === 404) {
      return NextResponse.json(null, { status: 200 });
    }
    return upstreamErrorResponse(error);
  }
}
