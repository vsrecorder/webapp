/*
 * データの引用(出典の書き方)。
 *
 * 環境のまとめを書く人(note・ブログ・動画)が、集計の出典として開催日のページへリンクしていた
 * (2026-11、本番のログで外部サイトからの流入はこの 1 人だけ)。引用してよいのか・どう書けばよいのかが
 * ページに無かったので、利用条件のページ(/citation)と、コピーできる出典の一行を置く。
 */

// 利用条件のページ
export const CITATION_PATH = "/citation";
export const CITATION_PAGE_TITLE = "データの引用について";

// お問い合わせフォーム(フッターの「お問い合わせ」と同じ)
export const CONTACT_FORM_URL = "https://forms.gle/pN8vUF9sQMPnZWc5A";

// 出典に書く URL。utm などを付けない、そのページの正規の URL にする(リンクとして張られる URL になる)
export function citationUrl(path: string, domain = process.env.VSRECORDER_DOMAIN): string {
  return `https://${domain}${path}`;
}

/*
 * 出典の一行。「出典: バトレコ「ページの題名」 URL」。
 * そのまま貼ればリンクになる形(note・X・YouTube の概要欄は URL を自動でリンクにする)。
 */
export function citationText({ title, url }: { title: string; url: string }): string {
  return `出典: バトレコ「${title}」 ${url}`;
}
