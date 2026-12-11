import type { NotificationCategory, NotificationType } from "@app/types/notification";

/*
 * 通知を押したときの移動先を決める。
 *
 * ふつうは通知が持つ link_url をそのまま使う。読み替えるのは、バッジ獲得・称号・ランクの通知が
 * 持つ "/users" だけで、これはホームへ送る。
 *
 * 称号とバッジのパネルは、以前はトレーナー情報のページ(/users)にも並んでいたが、今はホームにだけ
 * ある。core-apiserver はこれらの通知のリンク先を "/users" で保存してきたので、すでに届いている
 * 通知は、そのままだと称号もバッジも無いページへ着く。保存済みの通知を書き換える代わりに、
 * 押したときにここで読み替える(core-apiserver が作る新しい通知は、はじめから "/" を持つ)。
 *
 * 別オリジンへ解決される値の検査(utils/url の isSameOriginPath)は、呼び出し側が結果に対して行う。
 */
const MOVED_TO_HOME_CATEGORIES: ReadonlySet<NotificationCategory> = new Set([
  "badge",
  "designation",
  "rank",
]);

export function notificationLinkPath(
  notification: Pick<NotificationType, "category" | "link_url">,
): string | null {
  if (notification.link_url === "/users" && MOVED_TO_HOME_CATEGORIES.has(notification.category)) {
    return "/";
  }

  return notification.link_url;
}
