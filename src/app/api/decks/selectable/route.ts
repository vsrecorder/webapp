import { NextResponse } from "next/server";

import { auth } from "@app/auth";

import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

import { SelectableDeckType } from "@app/types/deck";

// 記録一覧の絞り込みで使用デッキに選べるデッキ(本人のデッキすべてと、記録に残っている削除済みのデッキ)
async function getSelectableDecks(token: string): Promise<SelectableDeckType[]> {
  return await fetchUpstream<SelectableDeckType[]>(upstreamUrl`/api/v1beta/decks/selectable`, {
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
    const decks = await getSelectableDecks(token);

    return NextResponse.json(decks, { status: 200 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
