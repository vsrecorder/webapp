import { NotificationType, NotificationsGetResponseType } from "@app/types/notification";
import { fetchCoreApi } from "@app/utils/coreApiFetch";
import { NOTIFICATIONS_LIMIT } from "@app/utils/notificationList";
import { upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

/*
 * ヘッダーのベルが最初に出す通知一覧を、ヘッダーの描画中にサーバで取る。
 *
 * 以前はベルがマウント後に(ページの描画が落ち着くのを 2〜3 秒待ってから)自分で取っていたので、
 * サーバの HTML には未読の印が無く、ページを読み直すたびに印が数秒消えていた(2026-12-12)。
 * ここで先に取って渡せば、最初の描画から印が出る。ベルは渡された一覧で始め、最初の取得を省く
 * (上流へ行く回数は変わらない。画面からの1回が、サーバからの1回に移るだけ)。
 *
 * 取れなければ undefined を返し、ベルが従来どおり自分で取る。
 */

// 上限は短くする。ヘッダーは全ページの応答の頭にいて、ここで待つとどのページも表示が遅れる。
// 上流はふつう数ミリ秒で返す(本番の 2026-12-12 の実測で中央値 3.9ms・95% 点 15ms)。
// 未読の印は遅れても差し支えないので、遅いときはすぐ諦めてベルに任せる
export const HEADER_NOTIFICATIONS_TIMEOUT_MS = 300;

export async function getHeaderNotifications(
  userId: string,
): Promise<NotificationType[] | undefined> {
  try {
    const res = await fetchCoreApi(
      upstreamUrl`/api/v1beta/notifications?limit=${String(NOTIFICATIONS_LIMIT)}`,
      {
        cache: "no-store",
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: "Bearer " + signUpstreamToken(userId),
        },
        signal: AbortSignal.timeout(HEADER_NOTIFICATIONS_TIMEOUT_MS),
      },
    );

    // エラー応答の本文を通知として描かないよう、200 以外は取れなかったものとして扱う
    if (res.status !== 200) return undefined;

    const data = (await res.json()) as NotificationsGetResponseType;

    return Array.isArray(data.notifications) ? data.notifications : undefined;
  } catch {
    // 時間切れ・上流の失敗。ヘッダーは出し、ベルが自分で取る(ここでログを出すと、
    // 上流の入れ替えのたびに全ページぶん並ぶ。失敗そのものは上流側のログに残る)
    return undefined;
  }
}
