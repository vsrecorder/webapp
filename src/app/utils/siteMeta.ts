import type { Metadata } from "next";

// サイト全体の title / description(ルートレイアウトとトップの構造化データで共用)。
//
// 同名の別サービス(batoreco.com: ポケモンチャンピオンズのダメージ計算ツール)があり、
// 「バトレコ」単体の検索ではそちらを探している人も混ざる(2026-08 の GSC で CTR 8%)。
// 検索結果の1行目で「ポケカの方」と分かるよう、サービス名の直後に「ポケカ」を置く。
// 「バトレコ ポケカ」での指名検索は取れている(同期間 10表示・8クリック)ので、その形に寄せる。
export const SITE_TITLE = "バトレコ｜ポケカの対戦記録・シティリーグ結果";

export const SITE_DESCRIPTION =
  "ポケカ（ポケモンカード）の対戦記録を無料で残せるサービス。使用デッキ・対戦相手・勝敗を記録して勝率を振り返り、ジムバトルやシティリーグの戦績を管理できます。全国のシティリーグ結果と優勝デッキも掲載。";

/*
 * 検索結果での画像の出し方(全ページ共通の <meta name="robots">)。
 *
 * max-image-preview:large を書かないと、Google が検索結果や Discover に出す画像は「標準の大きさ」まで
 * になる。Discover に大きい画像で載るには、幅 1200px 以上の画像と、この指定(または AMP)が要る。
 * OGP 画像は 1200×630 で画像の側の条件は満たしていたが、指定が無かった(2026-12-28 までは
 * robots の meta 自体が全ページに無かった)。
 *
 * index・follow は書かない。書かなくても既定で索引されるうえ、「見つかりません」のページには
 * Next.js が noindex の meta を別に足すので、ここで index と書くと同じページに index と noindex が
 * 並んでしまう(検索エンジンは厳しいほうを採るが、紛らわしい)。
 *
 * ログイン後のページなど、自分で robots(noindex)を指定しているページは、その指定がこれを
 * 置き換える(索引されないページなので、画像の指定は要らない)。
 */
export const SITE_ROBOTS = {
  "max-image-preview": "large",
} as const satisfies Metadata["robots"];
