import { NextRequest, NextResponse } from "next/server";

import { auth } from "@app/auth";

import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

import { DeckGetAllType } from "@app/types/deck";
import { DECK_OPTIONS_SORT } from "@app/utils/deckOptions";

// sort が選択肢の並び(DECK_OPTIONS_SORT)なら上流へ渡す。ほかの値・指定なしは登録の新しい順(これまでどおり)
async function getAllDecks(token: string, sort: string | null): Promise<DeckGetAllType> {
  const url =
    sort === DECK_OPTIONS_SORT
      ? upstreamUrl`/api/v1beta/decks/all?sort=${DECK_OPTIONS_SORT}`
      : upstreamUrl`/api/v1beta/decks/all`;

  return await fetchUpstream<DeckGetAllType>(url, {
    method: "GET",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json",
    },
  });
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const token = signUpstreamToken(session.user.id);

  try {
    const decks = await getAllDecks(token, new URL(request.url).searchParams.get("sort"));

    return NextResponse.json(decks, { status: 200 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
