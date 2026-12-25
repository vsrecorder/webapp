import { NextResponse } from "next/server";

import { auth } from "@app/auth";

import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

import { TagType } from "@app/types/tag";

// デッキ一覧の絞り込みで選べるタグ(本人のデッキに付いているタグ。ACE SPEC が先、そのあとに自分のタグ)
async function getDeckFilterTags(token: string): Promise<TagType[]> {
  return await fetchUpstream<TagType[]>(upstreamUrl`/api/v1beta/decks/tags`, {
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
    const tags = await getDeckFilterTags(token);

    return NextResponse.json(tags, { status: 200 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
