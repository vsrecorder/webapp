import { MetadataRoute } from "next";

// robots.ts も sitemap.ts と同様にビルド時に静的生成されるため、実行時にしか渡らない
// VSRECORDER_DOMAIN が undefined のまま焼き込まれる。リクエスト時に評価させる。
export const dynamic = "force-dynamic";

// 検索エンジンにクロールさせないパス。
//
// Google のクロール割当はこのサイトに対して1日15件程度しか無く(2026-08 の GSC 実測)、
// 索引に載せる価値の無い URL に使わせると、その分だけシティリーグ結果ページの消化が遅れる。
// 実際に GSC の「クロール済み - インデックス未登録」に上がっていたのは全て以下の URL だった。
//
//   /__/       Firebase Authentication の補助ページ。authDomain をこのドメインにしているため
//              200 で返り、クエリ違いで何度も拾われていた
//   /api/      BFF(ルートハンドラ)。HTML ではない
//   /decks /records /users /calendar
//              ログイン必須ページ。未認証は proxy.ts が 307 で返すが、クロール自体を止める
//   /auth/     サインインエラー画面
//   /health    死活監視(外形監視の /health と、前方一致で docker の healthcheck の /health/web も含む)
//
// 前方一致なので /decks は /decks/xxx も含む。/deck_meta は "/decks" に一致しない。
const DISALLOW_PATHS = [
  "/__/",
  "/api/",
  "/decks",
  "/records",
  "/users",
  "/calendar",
  "/auth/",
  "/health",
];

/*
 * AI 検索のクローラ。回答に出典としてページへのリンクを出すもの(検索用の索引づくりと、利用者の質問を
 * 受けてその場でページを読みに来るもの)だけを載せる。
 *
 * このファイルは許可するものだけを並べる作りで、載っていないクローラは末尾の "*" で全て不許可になる。
 * そのため AI 検索も不許可のままで、OpenAI の案内では、不許可のサイトは ChatGPT の検索の回答に
 * 要約つきでは出ない(リンクだけになる)。一方で需要はあり、本番のログ(2026-11-29〜12-27)では、
 * 利用者の質問を受けた ChatGPT-User が大会結果のページを約 1,350 回読みに来て、ChatGPT からの着地が
 * 26 回あった。
 *
 *   OAI-SearchBot / ChatGPT-User       ChatGPT の検索の索引 / 利用者の質問を受けた取得
 *   PerplexityBot / Perplexity-User    Perplexity の検索の索引 / 同上
 *   Claude-SearchBot / Claude-User     Claude の検索の索引 / 同上
 *
 * 学習用のクローラ(GPTBot・ClaudeBot・Google-Extended・CCBot・meta-externalagent・Bytespider など)は
 * 載せない。"*" のまま不許可にする。検索に出すことと、学習に使わせることは別の判断なので、
 * 学習用を許可するときはここへ足さず、別の組として分けて書くこと。
 * Gemini と Copilot の回答は Googlebot・bingbot の索引から作られるので、追加は要らない。
 */
const AI_SEARCH_USER_AGENTS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "Claude-SearchBot",
  "Claude-User",
];

export default function robots(): MetadataRoute.Robots {
  const domain = process.env.VSRECORDER_DOMAIN;

  return {
    rules: [
      {
        // OGP の取得用。従来どおり全体を許可する。
        userAgent: "Twitterbot",
        allow: "/",
      },
      {
        userAgent: [
          "Googlebot",
          "Googlebot-Image",
          "AdsBot-Google-Mobile",
          "AdsBot-Google",
          "Mediapartners-Google",
          "Google-Safety",
        ],
        allow: "/",
        disallow: DISALLOW_PATHS,
      },
      {
        userAgent: ["Applebot", "bingbot", "Y!J-BRW", "Linespider", "notebot"],
        allow: "/",
        disallow: DISALLOW_PATHS,
      },
      {
        userAgent: AI_SEARCH_USER_AGENTS,
        allow: "/",
        disallow: DISALLOW_PATHS,
      },
      {
        userAgent: "*",
        disallow: "/",
      },
    ],
    sitemap: `https://${domain}/sitemap.xml`,
  };
}
