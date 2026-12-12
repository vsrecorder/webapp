import { NextResponse } from "next/server";

import { auth } from "@app/auth";

import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

import { UsedDeckType } from "@app/types/deck";

// 本人の記録で使ったデッキ(記録一覧の絞り込みの使用デッキの候補)
async function getUsedDecks(token: string): Promise<UsedDeckType[]> {
  return await fetchUpstream<UsedDeckType[]>(upstreamUrl`/api/v1beta/decks/used`, {
    method: "GET",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json",
    },
  });
}

export async function GET() {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const token = signUpstreamToken(session.user.id);

  try {
    const decks = await getUsedDecks(token);

    return NextResponse.json(decks, { status: 200 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
