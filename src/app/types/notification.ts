export type NotificationCategory =
  | "badge"
  | "streak"
  | "designation"
  | "rank"
  | "official_event"
  | "announcement"
  | "weekly_report"
  // 月の切り替わり・環境の切り替わりに届く、終わった期間のバトルレポート
  | "monthly_report"
  | "environment_report"
  // 年のバトルレポート(その年の12月に、日を決めて1回届く)
  | "yearly_report"
  | "reminder"
  | "env_news"
  // みんなの公開デッキの投稿へのいいね(日次のまとめ)。みんなの公開デッキは 2026-12-25 に提供を
  // 終了したので新しくは届かないが、届いた通知は一覧に残っている(リンク先は /shared_decks/{id}?d=…で、
  // 開くと提供の終了の案内が出る)
  | "like";

export type NotificationType = {
  id: string;
  created_at: string;
  category: NotificationCategory;
  title: string;
  body: string;
  link_url: string | null;
  is_read: boolean;
};

export type NotificationsGetResponseType = {
  notifications: NotificationType[];
};

export type UnreadCountResponseType = {
  unread_count: number;
};
