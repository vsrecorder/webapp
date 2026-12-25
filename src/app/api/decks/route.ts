import { NextResponse, NextRequest } from "next/server";

import { auth } from "@app/auth";

import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { readJsonBody } from "@app/utils/requestBody";
import { signUpstreamToken } from "@app/utils/upstreamToken";
import { toDeckPage } from "@app/utils/deckListPage";
import { deckListUpstreamUrl } from "@app/utils/deckListServer";
import { DeckListFilter, parseDeckListFilter } from "@app/utils/deckListFilter";
import { DeckListSort, parseDeckListSort } from "@app/utils/deckListPrefs";

import {
  DeckGetResponseType,
  DeckCreateRequestType,
  DeckCreateResponseType,
} from "@app/types/deck";

async function getDecks(
  token: string,
  archived: boolean,
  cursor: string,
  filter: DeckListFilter,
  sort: DeckListSort,
): Promise<DeckGetResponseType> {
  // バックエンドは次ページの有無を返さないので、1件多く取ってはみ出しの有無で決める。
  // クライアントが次ページを先読みして判定していた頃は、その往復ぶん初回表示が遅れていた
  const fetched = await fetchUpstream<DeckGetResponseType>(
    deckListUpstreamUrl({ archived, cursor, filter, sort }),
    {
      method: "GET",
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/json",
      },
    },
  );

  return toDeckPage(fetched);
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const token = signUpstreamToken(session.user.id);

  try {
    const { searchParams } = new URL(request.url);
    const archivedParam = searchParams.get("archived");
    const archived = archivedParam === "true";
    const cursor = searchParams.get("cursor") ?? "";

    // 絞り込み(記録での使用と期間・タグ・キーワード)。ページの URL と同じキーで受ける
    const filter = parseDeckListFilter((key) => searchParams.get(key));

    // 並び順(recent = 最近使った順 / matches = 対戦数が多い順。無ければ登録が新しい順)。
    // 知らない値は既定にする(画面は決まった値しか送らない)
    const sort = parseDeckListSort(searchParams.get("sort"));

    const decks = await getDecks(token, archived, cursor, filter, sort);

    return NextResponse.json(decks, { status: 200 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const token = signUpstreamToken(session.user.id);

  try {
    const deck = await readJsonBody<DeckCreateRequestType>(request);

    const created = await fetchUpstream<DeckCreateResponseType>(
      upstreamUrl`/api/v1beta/decks`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(deck),
      },
    );

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
