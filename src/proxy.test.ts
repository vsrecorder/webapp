import { describe, expect, it } from "vitest";

import { NextRequest } from "next/server";

import { config, proxy } from "./proxy";

/*
 * proxy(旧 middleware)が、ページの応答に要求ごとの nonce を載せた CSP を付けること。
 *
 * NextResponse.next({ request: { headers } }) で差し替えた要求ヘッダは、応答の
 * x-middleware-request-<名前> ヘッダとして Next.js へ渡る(x-middleware-override-headers に
 * 名前の一覧)。ここではそれを読んで、描画側へ届く値を確かめる。
 */
function get(path: string, headers: Record<string, string> = {}) {
  return proxy(new NextRequest(`https://vsrecorder.mobi${path}`, { headers }));
}

function nonceIn(csp: string | null): string | undefined {
  return csp?.match(/'nonce-([^']+)'/)?.[1];
}

describe("proxy の Content-Security-Policy", () => {
  it("ページの応答に、nonce を載せた CSP を付ける", () => {
    const res = get("/");
    const csp = res.headers.get("Content-Security-Policy");

    expect(nonceIn(csp)).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });

  it("描画側(Next.js と layout.tsx)へ、応答と同じ nonce を渡す", () => {
    const res = get("/cityleague_results");
    const nonce = nonceIn(res.headers.get("Content-Security-Policy"));

    expect(nonce).toBeDefined();
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(res.headers.get("x-middleware-request-content-security-policy")).toBe(
      res.headers.get("Content-Security-Policy"),
    );
    expect(res.headers.get("x-middleware-override-headers")).toContain("x-nonce");
    expect(res.headers.get("x-middleware-override-headers")).toContain("content-security-policy");
  });

  it("nonce は要求ごとに変わる", () => {
    const nonces = new Set(
      Array.from({ length: 50 }, () => nonceIn(get("/").headers.get("Content-Security-Policy"))),
    );

    expect(nonces.size).toBe(50);
  });

  it("利用者が送ってきた x-nonce と CSP は使わず、自分で作った値で上書きする", () => {
    const res = get("/", {
      "x-nonce": "attacker",
      "content-security-policy": "script-src 'nonce-attacker' 'unsafe-inline' *",
    });
    const nonce = nonceIn(res.headers.get("Content-Security-Policy"));

    expect(nonce).not.toBe("attacker");
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(res.headers.get("x-middleware-request-content-security-policy")).not.toContain(
      "attacker",
    );
  });

  it("ほかの要求ヘッダ(Cookie など)は、そのまま描画側へ渡す", () => {
    const res = get("/", { cookie: "a=1", "accept-language": "ja" });

    expect(res.headers.get("x-middleware-request-cookie")).toBe("a=1");
    expect(res.headers.get("x-middleware-request-accept-language")).toBe("ja");
  });

  it("流入元の Cookie を保存する応答にも CSP が付く", () => {
    const res = get("/?utm_source=x&utm_medium=social");

    expect(res.cookies.get("vsr_attr")).toBeDefined();
    expect(nonceIn(res.headers.get("Content-Security-Policy"))).toBeDefined();
  });
});

describe("proxy のログイン必須ページのガード(CSP を足しても変わらないこと)", () => {
  it("未ログインでログイン必須のページを開くと、/ へ 307 で返す", () => {
    const res = get("/records/create?pd=1");

    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location") ?? "");
    expect(location.pathname).toBe("/");
    expect(location.searchParams.get("next")).toBe("/records/create?pd=1");
  });

  it("未ログインでも、公開ページはそのまま通す", () => {
    const res = get("/shared_decks");

    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("proxy の対象(matcher)", () => {
  // Next.js は matcher を「^」と「$」で挟んだ正規表現として評価する
  const pattern = new RegExp(`^${config.matcher[0]}$`);

  it.each([
    "/",
    "/records",
    "/records/create",
    "/cityleague_results/2027s1",
    "/shared_decks/01JABC",
    // 存在しないパスの 404 ページも HTML なので、nonce が要る
    "/wp-login.php",
    "/.env",
    "/users/abc.def",
  ])("%s はページとして通す", (path) => {
    expect(pattern.test(path)).toBe(true);
  });

  it.each([
    "/api/users/abc",
    "/_next/static/chunks/main.js",
    "/_next/image",
    "/sw.js",
    "/icon.png",
    "/apple-icon.png",
    "/icon-192x192.png",
    "/robots.txt",
    "/sitemap.xml",
    "/manifest.webmanifest",
    "/favicon.ico",
  ])("%s は通さない", (path) => {
    expect(pattern.test(path)).toBe(false);
  });
});

/*
 * 他サイトのページから送られてきた、API への書き込みを断ること。
 *
 * API ルートは matcher で「Sec-Fetch-Site が cross-site・same-site の要求」だけが proxy を通る。
 * proxy の中でも同じ条件を見ている(matcher を広げても、通すべき要求を断らないように)。
 */
describe("proxy の、他サイトからの書き込みの検査", () => {
  function send(method: string, path: string, headers: Record<string, string> = {}) {
    return proxy(new NextRequest(`https://vsrecorder.mobi${path}`, { method, headers }));
  }

  const writes = ["POST", "PUT", "PATCH", "DELETE"];

  it.each(["cross-site", "same-site"])("Sec-Fetch-Site が %s の書き込みは 400 で断る", async (site) => {
    for (const method of writes) {
      // 本文を読む route も、本文の無い route(削除・いいね・既読)も同じ
      for (const path of ["/api/records", "/api/api_tokens/abc", "/api/deck_code_posts/abc/like"]) {
        const res = send(method, path, { "sec-fetch-site": site });

        expect(res.status, `${method} ${path}`).toBe(400);
        expect(res.headers.get("x-middleware-next")).toBeNull();
        await expect(res.json()).resolves.toEqual({ error: "cross-site request is not allowed" });
      }
    }
  });

  it("断るときの状態は、fail2ban が数える 403・404・444 にしない", () => {
    // よそのページが利用者のブラウザに繰り返し送らせると、利用者の IP が締め出されるため
    const res = send("POST", "/api/records", { "sec-fetch-site": "cross-site" });

    expect([403, 404, 444]).not.toContain(res.status);
  });

  // null は Sec-Fetch-Site を送らない要求(curl など、ブラウザ以外)
  it.each(["same-origin", "none", null])(
    "画面からの書き込み・ブラウザ以外からの書き込み(Sec-Fetch-Site: %s)は通す",
    (site) => {
      for (const method of writes) {
        const res = send(method, "/api/records", site === null ? {} : { "sec-fetch-site": site });

        expect(res.status, method).toBe(200);
        expect(res.headers.get("x-middleware-next")).toBe("1");
      }
    },
  );

  it("他サイトからでも、読み取りは通す", () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      for (const site of ["cross-site", "same-site"]) {
        const res = send(method, "/api/cityleague_results", { "sec-fetch-site": site });

        expect(res.status, `${method} ${site}`).toBe(200);
        expect(res.headers.get("x-middleware-next")).toBe("1");
      }
    }
  });

  it("/api/auth/* は通す(Auth.js が自前で守る。外部の認証先から戻る要求を断らない)", () => {
    const res = send("POST", "/api/auth/callback/credentials", { "sec-fetch-site": "cross-site" });

    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");

    // 名前が似ているだけの経路は断る
    expect(send("POST", "/api/authx", { "sec-fetch-site": "cross-site" }).status).toBe(400);
  });

  it("大文字や前後の空白が混ざった値でも断る", () => {
    expect(send("POST", "/api/records", { "sec-fetch-site": " Cross-Site " }).status).toBe(400);
  });

  it("API の応答には、ページ用の CSP・流入元の Cookie を付けない", () => {
    for (const site of ["cross-site", "same-origin"]) {
      const res = send("POST", "/api/records?utm_source=x", { "sec-fetch-site": site, referer: "https://x.com/" });

      expect(res.headers.get("Content-Security-Policy")).toBeNull();
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });

  it("ページへの他サイトからの POST は、この検査の対象にしない(これまでどおり)", () => {
    const res = send("POST", "/", { "sec-fetch-site": "cross-site" });

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Security-Policy")).not.toBeNull();
  });

  it("matcher は、API ルートのうち他サイトから出た要求だけを対象にする", () => {
    expect(config.matcher.slice(1)).toEqual([
      { source: "/api/:path*", has: [{ type: "header", key: "sec-fetch-site", value: "cross-site" }] },
      { source: "/api/:path*", has: [{ type: "header", key: "sec-fetch-site", value: "same-site" }] },
    ]);
  });
});
