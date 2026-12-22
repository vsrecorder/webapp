import { NextRequest, NextResponse } from "next/server";

import { auth } from "@app/auth";

import { MatchNextTriesGetResponseType } from "@app/types/match_next_try";

import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

/*
 * 自分の対戦メモに書いた「次に試すこと：」の行(直近30日・新しい順)。
 *
 *   GET /api/matches/next_tries?deck_id=&exclude_record_id=&limit=
 *
 * 値の検査は上流が行う(不正なら 400 がそのまま返る)。ここでは知っている引数だけを渡す。
 */
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const token = signUpstreamToken(session.user.id);

  const params = new URLSearchParams();
  for (const key of ["deck_id", "exclude_record_id", "limit"]) {
    const value = request.nextUrl.searchParams.get(key);
    if (value) params.set(key, value);
  }

  try {
    const ret = await fetchUpstream<MatchNextTriesGetResponseType>(
      upstreamUrl`/api/v1beta/matches/next_tries?${params}`,
      {
        method: "GET",
        headers: {
          Authorization: "Bearer " + token,
          Accept: "application/json",
        },
      },
    );

    return NextResponse.json(ret, { status: 200 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
