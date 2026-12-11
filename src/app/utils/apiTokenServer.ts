import { NextResponse } from "next/server";

import { ApiTokenGetResponseType } from "@app/types/api_token";
import { UpstreamError, fetchUpstream, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

/*
 * アクセスキーの一覧を、サーバ側(BFF とユーザページ)から取る。
 *
 * ■ 上流の 404 は「機能が無い」として扱い、ブラウザへは 404 を返さない
 * 上流(core-apiserver)がまだこの機能を持たない版のとき、ルートが無く 404 が返る
 * (webapp だけ先に反映された場合)。BFF がそれをそのまま返すと、ユーザページを開くたびに
 * 利用者のグローバル IP で 404 が記録され、fail2ban の数に入る(/api/usersplayers と同じ理由)。
 * 一覧は「無効・0本」として返し、発行と無効化は 503 にする。
 */

/** 機能が無い(または止まっていて1本も無い)ときの一覧。カードはこれを見て何も出さない */
export const API_TOKENS_ABSENT: ApiTokenGetResponseType = {
  enabled: false,
  limit: 0,
  api_tokens: [],
};

export function isUpstreamNotFound(error: unknown): boolean {
  return error instanceof UpstreamError && error.status === 404;
}

/** 上流にこの機能が無いときの、発行・無効化の応答 */
export function apiTokenAbsentResponse(): NextResponse {
  return NextResponse.json({ message: "api token is currently disabled" }, { status: 503 });
}

// 上流の応答を、画面が前提にしている形へ揃える。項目が欠けた応答(古い版など)を
// そのまま渡すと、api_tokens.map がレンダー中に投げてページごとエラー画面に落ちる
function normalize(body: Partial<ApiTokenGetResponseType> | null): ApiTokenGetResponseType {
  return {
    enabled: body?.enabled === true,
    limit: typeof body?.limit === "number" ? body.limit : 0,
    api_tokens: Array.isArray(body?.api_tokens) ? body.api_tokens : [],
  };
}

/** 一覧を取る。token は上流へ渡す短命の JWT(signUpstreamToken)。signal は待つ上限を付けるとき */
export async function fetchApiTokens(
  token: string,
  signal?: AbortSignal,
): Promise<ApiTokenGetResponseType> {
  try {
    const body = await fetchUpstream<Partial<ApiTokenGetResponseType> | null>(
      upstreamUrl`/api/v1beta/users/api_tokens`,
      {
        method: "GET",
        headers: {
          Authorization: "Bearer " + token,
          Accept: "application/json",
        },
        signal,
      },
    );

    return normalize(body);
  } catch (error) {
    if (isUpstreamNotFound(error)) return API_TOKENS_ABSENT;
    throw error;
  }
}

/*
 * ユーザページ(サーバ側)が、カードの最初の描画に使う一覧を取る。
 *
 * カードは「無効で1本も無いなら何も出さない」ので、クライアントで後から取ると、
 * 取れるまで出すかどうかが決まらず、下に続くカードが動く。ここで取って渡しておく。
 * 取れなかったら null を返し、カードがクライアントで取り直す(ページの表示は止めない)。
 *
 * 待つ上限を付ける。/users には loading.tsx が無く、ここで固まるとページの応答そのものが
 * 遅れる(その間、利用者には遷移元の画面が出たまま)。遅いときは諦めてカードに任せる
 * (ダッシュボードの各パネルと同じ長さ。utils/dashboardServer.ts の PANEL_TIMEOUT_MS)。
 *
 * 取った時刻(fetchedAt)を添える。カードは、渡された一覧が取りたてだと分かるときに、マウント直後の
 * 取り直しを省く(utils/serverSnapshot.ts)。
 */
export const API_TOKENS_PAGE_TIMEOUT_MS = 2500;

export type ApiTokensForPage = {
  list: ApiTokenGetResponseType;
  // 一覧を取った時刻(ミリ秒)
  fetchedAt: number;
};

export async function getApiTokensForPage(uid: string): Promise<ApiTokensForPage | null> {
  try {
    const list = await fetchApiTokens(
      signUpstreamToken(uid),
      AbortSignal.timeout(API_TOKENS_PAGE_TIMEOUT_MS),
    );

    return { list, fetchedAt: Date.now() };
  } catch (error) {
    console.error("Failed to fetch api tokens:", error);
    return null;
  }
}
