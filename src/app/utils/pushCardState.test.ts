import { describe, expect, it } from "vitest";

import {
  PUSH_CARD_STATES,
  parsePushCardStateCookie,
  pushCardStateOf,
  pushCardView,
} from "@app/utils/pushCardState";

describe("parsePushCardStateCookie", () => {
  it.each(PUSH_CARD_STATES)("知っている形 %s は、そのまま受け取る", (state) => {
    expect(parsePushCardStateCookie(state)).toBe(state);
  });

  // cookie は誰でも書き換えられる。知らない値は無いものとして、骨格を出す
  it.each([undefined, null, "", "SUBSCRIBED", "subscribed ", "<script>", "granted"])(
    "知らない値 %s は null",
    (value) => {
      expect(parsePushCardStateCookie(value)).toBeNull();
    },
  );
});

describe("pushCardStateOf", () => {
  const base = { support: "supported", permission: "granted", subscribed: false, inAppBrowser: false } as const;

  it("判定の順は、iPhone のホーム画面 → 非対応 → ブロック → 登録の有無", () => {
    expect(pushCardStateOf({ ...base, support: "ios-needs-install", permission: "denied", subscribed: true })).toBe(
      "ios-install",
    );
    expect(pushCardStateOf({ ...base, support: "ios-needs-install", inAppBrowser: true })).toBe("ios-install-in-app");
    expect(pushCardStateOf({ ...base, support: "unsupported", permission: "denied" })).toBe("unsupported");
    expect(pushCardStateOf({ ...base, permission: "denied", subscribed: true })).toBe("denied");
    expect(pushCardStateOf({ ...base, subscribed: true })).toBe("subscribed");
    expect(pushCardStateOf({ ...base, permission: "default" })).toBe("not-subscribed");
  });
});

describe("pushCardView", () => {
  it("受け取っているときは解除、まだのときは受け取るボタンを出す", () => {
    expect(pushCardView("subscribed")).toEqual({ status: "この端末で受け取っています。", action: "unsubscribe" });
    expect(pushCardView("not-subscribed")).toEqual({
      status: "この端末ではまだ受け取っていません。",
      action: "subscribe",
    });
  });

  it.each(["denied", "unsupported", "ios-install", "ios-install-in-app"] as const)(
    "%s ではボタンを出さない",
    (state) => {
      expect(pushCardView(state).action).toBeNull();
      expect(pushCardView(state).status).not.toBe("");
    },
  );

  it("アプリ内ブラウザでは、ホーム画面に追加する手順ではなく Safari で開く案内にする", () => {
    expect(pushCardView("ios-install-in-app").status).toContain("Safari で開いてから");
    expect(pushCardView("ios-install").status).not.toContain("Safari で開いてから");
  });
});
