import Footer from "@app/components/organisms/Layout/Footer";

/*
 * 未ログインでも読めるページ(大会結果・対戦環境分析・規約など)の本文の下に、
 * サイト共通のフッターを置く。
 *
 * フッターは以前、トップ(Home / Dashboard)と /kizuna にしか出ていなかった。大会結果の
 * 約 9,800 ページ(個別 8,775 件とハブ)はサイトのほかの場所へのリンクを持たず、
 * /deck_meta・/terms・/privacy・/policy・/credits はロゴのほかにリンクが1本も無い
 * 行き止まりだった(2026-12-27 に本番の HTML を未ログインで取得して確認)。検索から直接
 * 開かれるページなので、そこからサイトのほかのコンテンツへ進めるようにする。
 *
 * 本文が短いページ(規約の一部)でも、フッターを画面の下端に置く。そのために、
 * <main> の中身ぶんの高さ(画面 − 上の余白 − 下の余白)を最低の高さにして、本文の側を伸ばす。
 * 上の余白は Layout の pt-14 / lg:pt-28、下の余白は --page-bottom-space(globals.css)。
 * フッターは下の余白ぶん食い込んで面を下端まで伸ばす作りなので、ここでは足さない。
 */
export default function PageWithFooter({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[calc(100svh-3.5rem-var(--page-bottom-space))] flex-col lg:min-h-[calc(100svh-7rem-var(--page-bottom-space))]">
      <div className="min-w-0 flex-1">{children}</div>
      <Footer />
    </div>
  );
}
