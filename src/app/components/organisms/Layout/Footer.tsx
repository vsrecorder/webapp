import Image from "next/image";
import Link from "next/link";
import { LuExternalLink } from "react-icons/lu";

import { auth } from "@app/auth";
import FooterCanvasColor from "@app/components/organisms/Layout/FooterCanvasColor";
import FooterWithdrawLink from "@app/components/organisms/Layout/FooterWithdrawLink";
import { getAppIconUrl } from "@app/utils/appIcon";
import { todayJSTDateString } from "@app/utils/date";
import { CITATION_PATH } from "@app/utils/citation";
import { CITYLEAGUE_SHOPS_PATH, CITYLEAGUE_SHOPS_TITLE } from "@app/utils/cityleagueShop";
import {
  cityleagueYearReviewDefaultYear,
  cityleagueYearReviewPath,
} from "@app/utils/cityleagueYearReview";
import { VSLAB_PUBLIC_ORIGIN } from "@app/utils/similarDecks";

// 大会結果を探す入口。シティリーグ結果の先頭の軸チップ(CityleagueBrowseSection)と同じ並び
const RESULT_LINKS = [
  { href: "/cityleague_results", label: "シティリーグ結果" },
  { href: "/cityleague_results/seasons", label: "シーズンから探す" },
  { href: "/cityleague_results/environments", label: "環境から探す" },
  { href: "/cityleague_results/months", label: "開催月から探す" },
  { href: "/cityleague_results/dates", label: "開催日から探す" },
  // 店舗(会場)ごとの結果の索引。店舗ごとのページへは、全ページからここを通って 2 回で届く
  { href: CITYLEAGUE_SHOPS_PATH, label: CITYLEAGUE_SHOPS_TITLE },
  { href: "/cityleague_results/championsleagues", label: "大型大会の結果" },
  // 開催前の大会の個別ページ(開催情報)への入口。ここから全ページが 1 回でつながる
  { href: "/cityleague_results/upcoming", label: "開催予定の大会" },
];

export default async function Footer() {
  const session = await auth();
  // 年ごとのまとめ(大会数・優勝デッキ)への入口。1 月のあいだは前の年を指す
  const reviewYear = cityleagueYearReviewDefaultYear(todayJSTDateString());
  const resultLinks = [
    ...RESULT_LINKS,
    { href: cityleagueYearReviewPath(reviewYear), label: `${reviewYear}年のまとめ` },
  ];
  const iconUrl = getAppIconUrl();

  return (
    /*
      左右は <main> の p-2 を、下は下部ナビのぶん空けた余白(--page-bottom-space)を
      打ち消して、面を画面の端まで届かせる。下部ナビは浮かせたバーなので、ここを
      地のままにするとバーの周りにだけページ背景が覗く。
      食い込んだぶんは padding で返して、中身の位置は変えない。
    */
    <footer
      className="app-footer -mx-2 mt-8 bg-neutral-900 dark:bg-neutral-950 dark:border-t dark:border-neutral-800 text-neutral-400"
      style={{
        marginBottom: "calc(var(--page-bottom-space) * -1)",
        paddingBottom: "var(--page-bottom-space)",
      }}
    >
      {/* 見えているあいだ、iOS で文書の外に覗く地をフッターの色に揃える */}
      <FooterCanvasColor />

      {/* 本体コンテンツ(Home/Dashboard)と同じ最大幅に揃える。
          片方だけ狭いとデスクトップでフッターの中身が中央に寄って見える */}
      <div className="max-w-2xl lg:max-w-6xl xl:max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8">
        {/* ブランド + リンクグループ */}
        {/* ブランドとリンクを横に並べるのは xl から。リンクが4グループになり、それより狭い幅では
            (ログイン後はサイドバーと左右の余白のぶん、さらに狭い)横に入りきらず、ブランドが
            縦書きのように潰れてリンクが右へはみ出した。入らない幅ではブランドを上の段に置く */}
        <div className="flex flex-col xl:flex-row xl:justify-between gap-8 pb-8 border-b border-neutral-800">
          {/* ブランドエリア */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              {/* 表示サイズが32px固定なので fill ではなく実寸で渡す。fill だと
                  <img> に width/height が付かず、遅延読み込み時に枠を確保できない
                  画像として扱われる(このロゴはページ末尾なので必ず遅延読み込みになる)。 */}
              <Image
                src={iconUrl}
                alt="バトレコ"
                width={32}
                height={32}
                className="w-8 h-8 shrink-0 object-contain rounded-lg"
              />
              <span className="text-white font-bold text-md">バトレコ</span>
            </div>
            <p className="text-xs leading-relaxed">
              ポケカプレイヤーのための
              <br />
              対戦記録サービス
            </p>
          </div>

          {/* リンクグループ。
              4グループをモバイルで横一列に並べると入りきらないため、
              モバイルだけ2列のグリッドに畳む。

              列の幅は半分ずつに固定せず、中身に合わせる(auto)。半分ずつだと幅 390px でも
              1列が約 150px しかなく、11文字の「本サービスにつきまして」(約 154px)が入らずに
              「本サービスにつきま／して」と語の途中で折れていた(360px では3つのリンクが折れた)。
              左右の余白(px-4)と列の間隔(gap-x-6)も、幅 360px で1行に収まる寸法にしてある。
              それでも入らない幅(344px 以下)では、break-keep と <wbr /> で文節の切れ目でだけ折る。 */}
          <div className="grid grid-cols-[auto_auto] gap-x-6 gap-y-8 break-keep min-[680px]:flex min-[680px]:gap-x-5 md:gap-x-8 lg:gap-x-10">
            {/* 未ログインでも読めるコンテンツへの導線。
                シティリーグ結果は個別ページが8,000件以上あるが、ここから辿れないと
                サイト内のどこからもリンクされない孤立ページ群になる。

                フッターは未ログインでも読めるページのすべてに出る(PageWithFooter)ので、
                ここに並べたページは、サイトのどのページからも1回で行ける。大会結果を探す軸
                (シーズン・環境・開催月・開催日・大型大会)は、どれも入口としてここに並べる。

                モバイルの2列では、行の多い「大会結果」「サービス」を上の段に、少ない
                「コンテンツ」「サポート」を下の段に置く(order)。4つが横に並ぶ幅(680px 以上)では
                書いた順に並ぶ。680px は、4つがどれも折り返さずに入る最小の幅(実測で約 660px)。 */}
            <div className="order-1 flex flex-col gap-2.5">
              <span className="text-xs text-neutral-400 uppercase tracking-widest font-bold">
                大会結果
              </span>
              {resultLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-sm hover:text-white transition-colors duration-150"
                >
                  {link.label}
                </Link>
              ))}
            </div>

            <div className="order-3 flex flex-col gap-2.5 min-[680px]:order-2">
              <span className="text-xs text-neutral-400 uppercase tracking-widest font-bold">
                コンテンツ
              </span>
              {/* 使い方のページ(/guide)。サービスを探している検索の受け皿で、ここが全ページからの入口になる */}
              <Link href="/guide" className="text-sm hover:text-white transition-colors duration-150">
                使い方
              </Link>
              <Link
                href="/deck_meta"
                className="text-sm hover:text-white transition-colors duration-150"
              >
                対戦環境分析
                <wbr />
                （β機能）
              </Link>
              <Link
                href="/kizuna"
                className="text-sm hover:text-white transition-colors duration-150"
              >
                きずな
                <wbr />
                （β版）
              </Link>
              {/* 姉妹サービス(シティリーグの入賞デッキの分析)。全ページから 1 回で行けるようにする。
                  同じ運営のサイトなのでリファラは渡す(向こうの流入元の手がかりになる) */}
              <a
                href={VSLAB_PUBLIC_ORIGIN}
                target="_blank"
                rel="noopener"
                className="flex items-center gap-1 text-sm hover:text-white transition-colors duration-150"
              >
                バトラボ
                <LuExternalLink className="text-xs shrink-0" />
              </a>
            </div>

            <div className="order-2 flex flex-col gap-2.5 min-[680px]:order-3">
              <span className="text-xs text-neutral-400 uppercase tracking-widest font-bold">
                サービス
              </span>
              <Link
                href="/terms"
                className="text-sm hover:text-white transition-colors duration-150"
              >
                利用規約
              </Link>
              <Link
                href="/privacy"
                className="text-sm hover:text-white transition-colors duration-150"
              >
                プライバシー
                <wbr />
                ポリシー
              </Link>
              <Link
                href="/policy"
                className="text-sm hover:text-white transition-colors duration-150"
              >
                本サービスに
                <wbr />
                つきまして
              </Link>
              <Link
                href="/credits"
                className="text-sm hover:text-white transition-colors duration-150"
              >
                クレジット
              </Link>
              {/* 結果や集計を記事・動画で引用するときの条件と、出典の書き方 */}
              <Link
                href={CITATION_PATH}
                className="text-sm hover:text-white transition-colors duration-150"
              >
                データの引用
                <wbr />
                について
              </Link>
            </div>

            <div className="order-4 flex flex-col gap-2.5">
              <span className="text-xs text-neutral-400 uppercase tracking-widest font-bold">
                サポート
              </span>
              <a
                href="https://forms.gle/pN8vUF9sQMPnZWc5A"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-sm hover:text-white transition-colors duration-150"
              >
                お問い合わせ
                <LuExternalLink className="text-xs shrink-0" />
              </a>
              {session && <FooterWithdrawLink userId={session.user.id} />}
            </div>
          </div>
        </div>

        {/* コピーライト */}
        <div className="flex justify-center pt-5 text-xs text-neutral-400">
          © {todayJSTDateString().slice(0, 4)} バトレコ
        </div>
      </div>
    </footer>
  );
}
