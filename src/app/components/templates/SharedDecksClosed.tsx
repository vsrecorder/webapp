import NextLink from "next/link";
import { LuMegaphone } from "react-icons/lu";

/*
 * 「みんなの公開デッキ」の提供の終了(2026-12-25)の案内。
 *
 * 機能は無くなったが、/shared_decks 配下の URL は外に残っている(X でシェアされた個別ページ、
 * 検索結果、届いている「いいね」の通知のリンク先、提供の終了を知らせた通知のリンク先)。
 * そこから来た人に、ただの「ページが見つかりません」ではなく、何が起きたかと、自分のデッキや
 * 記録は無事であることを伝える。
 *
 * 体裁はエラー画面(app/error.tsx)にそろえる(中央のカード・アイコン・見出し・本文・ボタン)。
 *
 * サーバコンポーネント(ページと not-found の両方から使う)なので、HeroUI の Link / Button ではなく
 * next/link を使う。
 */

// 見出しと本文は、句のかたまりごとに区切って持ち、かたまりを 1 行ずつ置く(読点の位置で改行)。
// 中央寄せの日本語を幅まかせで折ると、「終了しま／した」「見／せ合う」のように語の途中で折れて
// 読みにくい。幅まかせにせず、どの幅でも同じ位置で改行する。
//
// かたまりは、幅 320px の端末(カードの内側は約 250px)でも 1 行に収まる長さにする
// (本文 14px で全角 17 文字まで、見出し 18px で 13 文字まで)。超えると、かたまりの中で折れる。
const HEADING: readonly string[] = ["「みんなの公開デッキ」は", "提供を終了しました"];

const SENTENCES: readonly (readonly string[])[] = [
  ["2026年12月25日をもって、", "提供を終了しました。"],
  ["公開されていたデッキは、", "すべて非公開になっています。"],
  ["登録したデッキや対戦記録は、", "これまでどおりお使いいただけます。"],
];

function Phrases({ phrases }: { phrases: readonly string[] }) {
  return (
    <>
      {phrases.map((phrase) => (
        <span key={phrase} className="block">
          {phrase}
        </span>
      ))}
    </>
  );
}

export default function TemplateSharedDecksClosed() {
  return (
    <div className="flex min-h-[60svh] w-full flex-col items-center justify-center px-2 py-6 text-center">
      <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-neutral-100 bg-white px-6 py-8 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
        <span className="brand-gradient-soft flex h-14 w-14 items-center justify-center rounded-full">
          <LuMegaphone className="h-7 w-7 text-primary" aria-hidden />
        </span>

        <h1 className="text-lg font-black leading-snug text-neutral-800 dark:text-neutral-100">
          <Phrases phrases={HEADING} />
        </h1>

        <div className="flex flex-col gap-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
          {SENTENCES.map((phrases) => (
            <p key={phrases.join("")}>
              <Phrases phrases={phrases} />
            </p>
          ))}
        </div>

        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          ご利用ありがとうございました。
        </p>

        <NextLink
          href="/"
          className="mt-1 inline-flex h-10 items-center justify-center rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground"
        >
          バトレコのトップへ
        </NextLink>
      </div>
    </div>
  );
}
