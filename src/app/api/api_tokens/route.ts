import { NextRequest, NextResponse } from "next/server";

import { ApiTokenCreateResponseType } from "@app/types/api_token";

import {
  API_TOKEN_UPSTREAM_TIMEOUT_MS,
  apiTokenAbsentResponse,
  apiTokenTimeoutResponse,
  fetchApiTokens,
  isUpstreamNotFound,
  isUpstreamTimeout,
} from "@app/utils/apiTokenServer";
import { readJsonBody } from "@app/utils/requestBody";
import {
  BadRequestError,
  fetchUpstream,
  upstreamErrorResponse,
  upstreamUrl,
} from "@app/utils/upstream";
import { requireUpstreamToken } from "@app/utils/upstreamToken";

// キーの情報を、途中の経路(ブラウザ・CDN)に残させない
const NO_STORE = { "Cache-Control": "no-store" };

// 本人のアクセスキーの一覧。上流は uid をトークンから取るため、パスにユーザIDは載せない。
// キーそのもの(平文)もハッシュも、この応答には含まれない。
export async function GET() {
  const { token, response } = await requireUpstreamToken();
  if (response) return response;

  try {
    const apiTokens = await fetchApiTokens(token);

    return NextResponse.json(apiTokens, { status: 200, headers: NO_STORE });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}

// アクセスキーの発行。上限(409)・回数の制限(429)・停止中(503)の判定は上流に一元化する。
//
// キーそのものが載るのはこの応答だけ。ここでは保存もログ出力もしない
// (応答の本文を console に出さないこと。pm2 のログに残る)。
export async function POST(request: NextRequest) {
  const { token, response } = await requireUpstreamToken();
  if (response) return response;

  try {
    const body = await readJsonBody<{ name?: unknown; expires_in_days?: unknown }>(request);

    // 形だけを見て、上流へは決まった2項目だけを渡す。中身の検証(長さ・選べる日数)は上流が行う
    if (typeof body.name !== "string" || !Number.isInteger(body.expires_in_days)) {
      throw new BadRequestError("name and expires_in_days are required");
    }

    const created = await fetchUpstream<ApiTokenCreateResponseType>(
      upstreamUrl`/api/v1beta/users/api_tokens`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ name: body.name, expires_in_days: body.expires_in_days }),
        // 上流が応答しないときに、画面が諦めたあとも待ち続けない(utils/apiTokenServer.ts)
        signal: AbortSignal.timeout(API_TOKEN_UPSTREAM_TIMEOUT_MS),
      },
    );

    return NextResponse.json(created, { status: 201, headers: NO_STORE });
  } catch (error) {
    // 上流がまだこの機能を持たない版(utils/apiTokenServer.ts)
    if (isUpstreamNotFound(error)) return apiTokenAbsentResponse();
    // 上流が時間内に応答しなかった
    if (isUpstreamTimeout(error)) return apiTokenTimeoutResponse();

    return upstreamErrorResponse(error);
  }
}
