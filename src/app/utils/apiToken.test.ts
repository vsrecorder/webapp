import { describe, expect, it } from "vitest";

import { ApiTokenType } from "@app/types/api_token";
import {
  API_TOKEN_DEFAULT_LIFETIME_DAYS,
  API_TOKEN_LIFETIMES,
  API_TOKEN_NAME_MAX_LENGTH,
  apiTokenCreateErrorMessage,
  apiTokenFullMessage,
  isApiTokenCreateBlockedStatus,
  isApiTokenLifetimeDays,
  isAppJsonResponse,
  isValidApiTokenName,
  mcpEndpointUrl,
  musePrompt,
  usableApiTokenCount,
} from "@app/utils/apiToken";

const token = (overrides: Partial<ApiTokenType> = {}): ApiTokenType => ({
  id: "01KZNTTDTF88D814T7GQHGYNTX",
  name: "Muse",
  token_hint: "Ab3d",
  created_at: "2026-12-11T12:00:00+09:00",
  expires_at: "2027-03-11T12:00:00+09:00",
  expired: false,
  last_used_at: null,
  ...overrides,
});

describe("有効期限の選択肢", () => {
  it("運営者が決めた 30日・90日・1年 で、既定は 90日", () => {
    expect(API_TOKEN_LIFETIMES.map((lifetime) => lifetime.days)).toEqual([30, 90, 365]);
    expect(API_TOKEN_DEFAULT_LIFETIME_DAYS).toBe(90);
  });

  it("選べる日数だけを通す", () => {
    expect(isApiTokenLifetimeDays(30)).toBe(true);
    expect(isApiTokenLifetimeDays(365)).toBe(true);
    expect(isApiTokenLifetimeDays(0)).toBe(false);
    expect(isApiTokenLifetimeDays(60)).toBe(false);
    expect(isApiTokenLifetimeDays("90")).toBe(false);
  });
});

describe("isValidApiTokenName", () => {
  it("空・空白だけは通さない", () => {
    expect(isValidApiTokenName("")).toBe(false);
    expect(isValidApiTokenName("  　 ")).toBe(false);
  });

  it("前後の空白を除いた長さで、上限ちょうどまで通す", () => {
    expect(isValidApiTokenName("あ".repeat(API_TOKEN_NAME_MAX_LENGTH))).toBe(true);
    expect(isValidApiTokenName(` ${"a".repeat(API_TOKEN_NAME_MAX_LENGTH)} `)).toBe(true);
    expect(isValidApiTokenName("a".repeat(API_TOKEN_NAME_MAX_LENGTH + 1))).toBe(false);
  });

  it("絵文字は上流と同じく1文字と数える", () => {
    // UTF-16 では1つが2単位。単位で数えると 32 個で 64 になり通らなくなる
    expect(isValidApiTokenName("🤖".repeat(API_TOKEN_NAME_MAX_LENGTH))).toBe(true);
    expect(isValidApiTokenName("🤖".repeat(API_TOKEN_NAME_MAX_LENGTH + 1))).toBe(false);
  });

  it("改行などの制御文字は通さない", () => {
    expect(isValidApiTokenName("Muse\n家用")).toBe(false);
    expect(isValidApiTokenName("Muse\t")).toBe(true); // 末尾のタブは前後の空白として除かれる
    expect(isValidApiTokenName("Mu\tse")).toBe(false);
  });
});

describe("usableApiTokenCount", () => {
  it("期限切れは数えない", () => {
    expect(usableApiTokenCount([])).toBe(0);
    expect(
      usableApiTokenCount([token(), token({ id: "b", expired: true }), token({ id: "c" })]),
    ).toBe(2);
  });
});

describe("apiTokenCreateErrorMessage", () => {
  it("上限に達しているときは、上限の本数と次にすることを伝える", () => {
    const message = apiTokenCreateErrorMessage(409, { limit: 5 });
    expect(message).toContain("5本まで");
    expect(message).toContain("無効にして");
  });

  it("回数の制限は待つよう伝える", () => {
    expect(apiTokenCreateErrorMessage(429, { limit: 5 })).toContain("1時間ほど待って");
  });

  it("運用者が止めている 503 は停止中と伝える", () => {
    expect(apiTokenCreateErrorMessage(503, { limit: 5 })).toContain("一時的に停止");
  });

  it("上流に届かなかった 503(アップデート中)は、ここでは文を決めない", () => {
    expect(apiTokenCreateErrorMessage(503, { limit: 5, unavailable: true })).toBeNull();
  });

  it("それ以外は呼び出し側の汎用の文に任せる", () => {
    expect(apiTokenCreateErrorMessage(401, { limit: 5 })).toBeNull();
    expect(apiTokenCreateErrorMessage(500, { limit: 5 })).toBeNull();
  });
});

describe("isApiTokenCreateBlockedStatus", () => {
  it("もう一度押しても通らないのは、使えるキーの上限(409)と発行の回数の上限(429)", () => {
    expect(isApiTokenCreateBlockedStatus(409)).toBe(true);
    expect(isApiTokenCreateBlockedStatus(429)).toBe(true);
  });

  it("入力の不備・ログイン切れ・停止中・サーバの失敗は、直せば通るので止めない", () => {
    for (const status of [400, 401, 500, 502, 503, 504]) {
      expect(isApiTokenCreateBlockedStatus(status), String(status)).toBe(false);
    }
  });

  it("上限の文は、断られたときの文と同じ", () => {
    expect(apiTokenFullMessage(5)).toBe(apiTokenCreateErrorMessage(409, { limit: 5 }));
  });
});

describe("isAppJsonResponse", () => {
  const withType = (contentType: string | null) =>
    new Response("x", { status: 503, headers: contentType === null ? {} : { "content-type": contentType } });

  it("バトレコのサーバが返す JSON を見分ける", () => {
    expect(isAppJsonResponse(withType("application/json"))).toBe(true);
    expect(isAppJsonResponse(withType("application/json; charset=utf-8"))).toBe(true);
    expect(isAppJsonResponse(withType("Application/JSON"))).toBe(true);
  });

  it("nginx が返す HTML や、種類の分からない応答は違うと答える", () => {
    expect(isAppJsonResponse(withType("text/html"))).toBe(false);
    expect(isAppJsonResponse(withType("text/html; charset=utf-8"))).toBe(false);
    expect(isAppJsonResponse(new Response(null, { status: 503 }))).toBe(false);
  });
});

describe("musePrompt", () => {
  it("運営者の指定の文面に、接続先の URL を差し込む(URL の前後の空白も含めて変えない)", () => {
    expect(musePrompt("https://vsrecorder.mobi/api/v1beta/mcp")).toBe(
      "バトレコのカスタムコネクタを作ってください。\n" +
        "\n" +
        "下記はMCPサーバのURLです。 https://vsrecorder.mobi/api/v1beta/mcp \n" +
        "\n" +
        "認証はBearerトークンで、利用時はすべてのリクエストにAuthorizationヘッダーを付けてください。",
    );
  });

  it("アクセスキーは文に入れない", () => {
    expect(musePrompt("https://vsrecorder.mobi/api/v1beta/mcp")).not.toMatch(/Bearer [A-Za-z0-9_-]{8,}/);
  });
});

describe("mcpEndpointUrl", () => {
  it("公開ドメインの MCP エンドポイントを返す", () => {
    expect(mcpEndpointUrl("vsrecorder.mobi")).toBe("https://vsrecorder.mobi/api/v1beta/mcp");
  });
});
