import { describe, expect, it } from "vitest";

import type { NotificationCategory } from "@app/types/notification";
import { notificationLinkPath } from "@app/utils/notificationLink";

describe("notificationLinkPath", () => {
  // 称号とバッジのパネルはホームにだけある。保存済みの通知は "/users" を持ったままなので読み替える
  it.each<NotificationCategory>(["badge", "designation", "rank"])(
    "%s の通知が持つ /users は、称号とバッジのあるホームへ送る",
    (category) => {
      expect(notificationLinkPath({ category, link_url: "/users" })).toBe("/");
    },
  );

  // core-apiserver が新しく作る通知は、はじめから "/" を持つ
  it.each<NotificationCategory>(["badge", "designation", "rank"])(
    "%s の通知がホームを持っていれば、そのまま返す",
    (category) => {
      expect(notificationLinkPath({ category, link_url: "/" })).toBe("/");
    },
  );

  // 読み替えるのは称号・バッジの通知だけ。ほかの種類が /users を指していたら、そこへ送る
  it.each<NotificationCategory>([
    "streak",
    "official_event",
    "announcement",
    "weekly_report",
    "monthly_report",
    "environment_report",
    "yearly_report",
    "reminder",
    "env_news",
    "like",
  ])("%s の通知の /users は読み替えない", (category) => {
    expect(notificationLinkPath({ category, link_url: "/users" })).toBe("/users");
  });

  it("/users と完全に同じ値だけを読み替える(下のページや問い合わせつきは別のページ)", () => {
    expect(notificationLinkPath({ category: "badge", link_url: "/users/report" })).toBe(
      "/users/report",
    );
    expect(notificationLinkPath({ category: "rank", link_url: "/users?link_player=1" })).toBe(
      "/users?link_player=1",
    );
  });

  it("ほかのリンク先とリンクなしは、そのまま返す", () => {
    expect(notificationLinkPath({ category: "reminder", link_url: "/records/create" })).toBe(
      "/records/create",
    );
    expect(notificationLinkPath({ category: "badge", link_url: null })).toBeNull();
    // 別オリジンの検査は呼び出し側の役目なので、ここでは形を変えない
    expect(notificationLinkPath({ category: "badge", link_url: "//example.com" })).toBe(
      "//example.com",
    );
  });
});
