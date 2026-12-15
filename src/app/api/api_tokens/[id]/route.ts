import { NextRequest, NextResponse } from "next/server";

import {
  API_TOKEN_UPSTREAM_TIMEOUT_MS,
  apiTokenAbsentResponse,
  apiTokenTimeoutResponse,
  isUpstreamNotFound,
  isUpstreamTimeout,
} from "@app/utils/apiTokenServer";
import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { requireUpstreamToken } from "@app/utils/upstreamToken";

// アクセスキーの ID は ULID(英数字26文字)。パスに載せる前に形式を絞る
const API_TOKEN_ID = /^[0-9A-Za-z]{26}$/;

// アクセスキーの無効化。上流は、存在しない・他人の ID でも 204 を返す(ID の存在を教えない)。
// 対象が本人のものかどうかは上流が uid(トークン)と突き合わせるので、ここでは形式だけを見る。
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { token, response } = await requireUpstreamToken();
  if (response) return response;

  const { id } = await params;

  if (!API_TOKEN_ID.test(id)) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  try {
    await fetchUpstream<null>(upstreamUrl`/api/v1beta/users/api_tokens/${id}`, {
      method: "DELETE",
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/json",
      },
      // 上流が応答しないときに、画面が諦めたあとも待ち続けない(utils/apiTokenServer.ts)
      signal: AbortSignal.timeout(API_TOKEN_UPSTREAM_TIMEOUT_MS),
    });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    // 上流がまだこの機能を持たない版(utils/apiTokenServer.ts)
    if (isUpstreamNotFound(error)) return apiTokenAbsentResponse();
    // 上流が時間内に応答しなかった
    if (isUpstreamTimeout(error)) return apiTokenTimeoutResponse();

    return upstreamErrorResponse(error);
  }
}
