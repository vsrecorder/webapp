// ヘッダーのベルが出す通知一覧の件数。
//
// サーバが最初に渡す一覧(utils/headerNotificationsServer)と、ベルが自分で取り直す一覧
// (organisms/Layout/NotificationBell)で同じ値を使う。未読の印は、この一覧の中の未読を数えたものなので、
// 件数が違うと、最初の描画と取り直しのあとで印の数が食い違う。
export const NOTIFICATIONS_LIMIT = 30;
