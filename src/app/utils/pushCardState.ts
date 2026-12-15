import type { PushPermission, PushSupport } from "@app/hooks/usePushSubscription";

/*
 * トレーナー情報のページの「通知」カードが、どの形で出るか。
 *
 * カードの中身は端末の状態(通知に対応しているか・許可・この端末で受け取っているか)で決まり、
 * サーバでは分からない。分かるまで骨格を出すと、ページを読み直すたびにカードが一瞬骨格に戻って
 * ちらつく(2026-12-12、運営者の録画)。そこで、前回この端末で出した形を cookie に覚えておき、
 * サーバはその形でカードを描く。端末の状態が分かったら、その形に差し替える(たいていは同じ)。
 *
 * 形を cookie に書くのはブラウザ(カード)だけ。cookie は誰でも書き換えられるので、知らない値は
 * 無いものとして扱う(骨格を出す)。中身は表示の形だけで、秘密は含まない。
 */

export const PUSH_CARD_STATE_COOKIE = "pushCardState";

// 1年保つ。通知の設定はそう頻繁に変わらないので、間隔が空いた再訪でも効かせたい
export const PUSH_CARD_STATE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const PUSH_CARD_STATES = [
  // この端末で受け取っている
  "subscribed",
  // まだ受け取っていない(受け取れる)
  "not-subscribed",
  // ブラウザでブロックされている
  "denied",
  // このブラウザは通知に対応していない
  "unsupported",
  // iPhone / iPad で、ホーム画面に追加すれば受け取れる
  "ios-install",
  // 同じく、ただし LINE や X のアプリ内ブラウザ(Safari で開き直す案内を出す)
  "ios-install-in-app",
] as const;

export type PushCardState = (typeof PUSH_CARD_STATES)[number];

export function parsePushCardStateCookie(value: string | null | undefined): PushCardState | null {
  return (PUSH_CARD_STATES as readonly string[]).includes(value ?? "")
    ? (value as PushCardState)
    : null;
}

/** 端末の状態から、カードの形を決める(判定の順は以前のカードと同じ) */
export function pushCardStateOf({
  support,
  permission,
  subscribed,
  inAppBrowser,
}: {
  support: PushSupport;
  permission: PushPermission;
  subscribed: boolean;
  inAppBrowser: boolean;
}): PushCardState {
  if (support === "ios-needs-install") return inAppBrowser ? "ios-install-in-app" : "ios-install";
  if (support === "unsupported") return "unsupported";
  if (permission === "denied") return "denied";

  return subscribed ? "subscribed" : "not-subscribed";
}

export type PushCardView = {
  // 説明文の後ろに続ける、この端末の状態
  status: string;
  // 出すボタン(無ければ null)
  action: "subscribe" | "unsubscribe" | null;
};

/** カードの形から、出す文とボタンを決める */
export function pushCardView(state: PushCardState): PushCardView {
  switch (state) {
    case "ios-install-in-app":
      // LINE や X のアプリ内ブラウザには「ホーム画面に追加」が無いので、その手順は案内しない
      return {
        status:
          "iPhone / iPad では、ホーム画面に追加したアプリからのみ通知を受け取れます。このページを Safari で開いてから「共有」→「ホーム画面に追加」をしてください。",
        action: null,
      };
    case "ios-install":
      return {
        status:
          "iPhone / iPad では、ホーム画面に追加したアプリからのみ通知を受け取れます。「共有」→「ホーム画面に追加」で開き直してください。",
        action: null,
      };
    case "unsupported":
      return { status: "このブラウザは通知に対応していません。", action: null };
    case "denied":
      return {
        status:
          "ブラウザで通知がブロックされています。ブラウザの設定でこのサイトの通知を許可すると受け取れます。",
        action: null,
      };
    case "subscribed":
      return { status: "この端末で受け取っています。", action: "unsubscribe" };
    case "not-subscribed":
      return { status: "この端末ではまだ受け取っていません。", action: "subscribe" };
  }
}
