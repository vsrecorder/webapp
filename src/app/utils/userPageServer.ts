import { UserType } from "@app/types/user";
import { UserGymGetResponseType } from "@app/types/user_gym";
import { UserPlayerType } from "@app/types/user_player";
import { fetchCoreApi } from "@app/utils/coreApiFetch";
import { fetchUpstream, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

/*
 * トレーナー情報のページ(/users)のカードが最初に出す値を、ページの描画中にサーバで取る。
 *
 * 以前は、名前とユーザID・プレイヤーズクラブとの連携・Myジムの3枚がマウント後に自分で取っていた。
 * サーバの HTML は3枚とも骨格で、ページを読み直す(Android の引っ張って更新など)たびに、
 * 出ていたカードが一瞬骨格に戻ってから中身に戻っていた(連携のカードはさらに遅れて戻る)。
 * 骨格の高さが実物と少し違うので、下のカードも上下に動いていた(2026-12-12、運営者の録画)。
 * ここで先に取っておけば、最初の描画から中身が出る(ホームの utils/dashboardServer と同じ考え方)。
 *
 * どれかが取れなくても undefined にしてページは出す(カードが従来どおり自分で取り直す)。
 * null と undefined は意味が違うので混ぜないこと:
 *   undefined = サーバでは取れなかった → カードが自分で取る
 *   null      = 取れた結果が「無い」   → カードは取りに行かない(未連携のプレイヤーID)
 */

// 1 本あたりの上限。/users には loading.tsx が無く、ここで固まるとページの応答そのものが遅れる。
// 遅いときは諦めてカードに任せる(アクセスキーの一覧・ホームの各パネルと同じ長さ)
export const USER_PAGE_TIMEOUT_MS = 2500;

export type UserPageInitialDataType = {
  // 名前とユーザIDのカード
  user?: UserType;
  // 連携済みのプレイヤーID。null は「未連携」(取れた上で無い)
  userPlayer?: UserPlayerType | null;
  // Myジムの一覧と上限
  myGyms?: UserGymGetResponseType;
  // これらを取った時刻(ミリ秒)。カードは、取りたてでなければマウント直後に裏で取り直す
  // (ルータキャッシュに残った描画結果を「戻る」で使い回したとき。utils/serverSnapshot)
  fetchedAt: number;
};

async function getJson<T>(label: string, url: string, headers: HeadersInit): Promise<T | undefined> {
  try {
    return await fetchUpstream<T>(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(USER_PAGE_TIMEOUT_MS),
    });
  } catch (error) {
    console.error(`failed to fetch ${label} for the user page`, error);
    return undefined;
  }
}

// 未連携は上流が 404 で返す。BFF(/api/usersplayers)と同じく null(取れた上で「無い」)にする。
// 機能を止めているとき(503)などは undefined にして、カードに任せる(カードが停止中の案内を出す)
async function getUserPlayer(headers: HeadersInit): Promise<UserPlayerType | null | undefined> {
  try {
    const res = await fetchCoreApi(upstreamUrl`/api/v1beta/usersplayers`, {
      cache: "no-store",
      method: "GET",
      headers,
      signal: AbortSignal.timeout(USER_PAGE_TIMEOUT_MS),
    });

    if (res.status === 404) return null;
    if (!res.ok) return undefined;

    return (await res.json()) as UserPlayerType;
  } catch (error) {
    console.error("failed to fetch the linked player for the user page", error);
    return undefined;
  }
}

export async function getUserPageInitialData(userId: string): Promise<UserPageInitialDataType> {
  const headers: HeadersInit = {
    Accept: "application/json",
    Authorization: "Bearer " + signUpstreamToken(userId),
  };

  const [user, userPlayer, myGyms] = await Promise.all([
    getJson<UserType>("user", upstreamUrl`/api/v1beta/users/${userId}`, headers),
    getUserPlayer(headers),
    getJson<UserGymGetResponseType>("my gyms", upstreamUrl`/api/v1beta/users/my_gyms`, headers),
  ]);

  return { user, userPlayer, myGyms, fetchedAt: Date.now() };
}
