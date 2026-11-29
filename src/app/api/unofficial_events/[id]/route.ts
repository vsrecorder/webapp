import { NextRequest, NextResponse } from "next/server";

import { auth } from "@app/auth";

import {
  UnofficialEventGetByIdResponseType,
  UnofficialEventUpdateRequestType,
  UnofficialEventUpdateResponseType,
} from "@app/types/unofficial_event";

import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { readJsonBody } from "@app/utils/requestBody";
import { optionalAuthorizationHeader, signUpstreamToken } from "@app/utils/upstreamToken";

// ログイン中なら本人として問い合わせる。core-apiserver は、持ち主か、公開記録から
// 参照されているイベントしか返さない(非公開記録のイベント名と日付を、IDだけで他人に
// 読ませないため)。トークンを付けないと、自分の非公開記録のイベントも 404 になる。
async function getUnofficialEventById(
  id: string,
  uid: string | undefined,
): Promise<UnofficialEventGetByIdResponseType> {
  return await fetchUpstream<UnofficialEventGetByIdResponseType>(
    upstreamUrl`/api/v1beta/unofficial_events/${id}`,
    {
      method: "GET",
      headers: {
        ...optionalAuthorizationHeader(uid),
        Accept: "application/json",
      },
    },
  );
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();

  try {
    const { id } = await params;

    const ret = await getUnofficialEventById(id, session?.user.id);

    return NextResponse.json(ret, { status: 200 });
  } catch (error) {
    // 存在しない ID の 404 やデプロイ中の 503 は、上流のステータスのまま返す(以前は全て 500 だった)
    return upstreamErrorResponse(error);
  }
}

export async function PUT(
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
    const unofficialEvent = await readJsonBody<UnofficialEventUpdateRequestType>(request);

    const updated = await fetchUpstream<UnofficialEventUpdateResponseType>(
      upstreamUrl`/api/v1beta/unofficial_events/${id}`,
      {
        method: "PUT",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(unofficialEvent),
      },
    );

    return NextResponse.json(updated, { status: 200 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}

export async function DELETE(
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

    await fetchUpstream<null>(upstreamUrl`/api/v1beta/unofficial_events/${id}`, {
      method: "DELETE",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
    });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
