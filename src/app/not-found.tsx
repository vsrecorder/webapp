import NextLink from "next/link";
import { LuSearchX } from "react-icons/lu";

/*
 * サイト全体の 404 の本文。存在しない URL と、各ページの notFound()(存在しない大会結果の番号・
 * 開催日など)で出る。
 *
 * これが無いと Next.js の既定の「404 This page could not be found.」(英語・戻る先なし)が出る。
 * 体裁は「みんなの公開デッキ」の終了の案内(templates/SharedDecksClosed)とエラー画面(app/error.tsx)に
 * そろえる(中央のカード・アイコン・見出し・本文・ボタン)。
 *
 * タブの見出しはここでは付けない(ここに書いても、画面が動き出したあとに 404 を投げたページ側の
 * 見出しへ書き戻される。shared_decks/layout.tsx の説明を参照)。
 *
 * サーバコンポーネントなので、HeroUI の Link / Button ではなく next/link を使う。
 * 文は、幅 320px の端末(カードの内側は約 250px、本文 14px で全角 17 文字まで)でも
 * かたまりの途中で折れないよう、かたまりごとに 1 行ずつ置く。
 */
export default function NotFound() {
  return (
    <div className="flex min-h-[60svh] w-full flex-col items-center justify-center px-2 py-6 text-center">
      <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-neutral-100 bg-white px-6 py-8 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
        <span className="brand-gradient-soft flex h-14 w-14 items-center justify-center rounded-full">
          <LuSearchX className="h-7 w-7 text-primary" aria-hidden />
        </span>

        <h1 className="text-lg font-black leading-snug text-neutral-800 dark:text-neutral-100">
          ページが見つかりません
        </h1>

        <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
          <span className="block">URL が間違っているか、</span>
          <span className="block">ページが移動・削除された</span>
          <span className="block">可能性があります。</span>
        </p>

        <NextLink
          href="/"
          className="mt-1 inline-flex h-10 items-center justify-center rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground"
        >
          バトレコのトップへ
        </NextLink>

        <NextLink
          href="/cityleague_results"
          className="text-sm font-bold text-primary underline underline-offset-2"
        >
          シティリーグ結果を見る
        </NextLink>
      </div>
    </div>
  );
}
