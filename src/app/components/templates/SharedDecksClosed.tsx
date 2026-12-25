import NextLink from "next/link";

/*
 * 「みんなの公開デッキ」の提供の終了(2026-12-25)の案内。
 *
 * 機能は無くなったが、/shared_decks 配下の URL は外に残っている(X でシェアされた個別ページ、
 * 検索結果、届いている「いいね」の通知のリンク先、提供の終了を知らせた通知のリンク先)。
 * そこから来た人に、ただの「ページが見つかりません」ではなく、何が起きたかと、自分のデッキや
 * 記録は無事であることを伝える。
 *
 * サーバコンポーネント(ページと not-found の両方から使う)なので、HeroUI の Link ではなく
 * next/link を使う。
 */
export default function TemplateSharedDecksClosed() {
  return (
    <div className="flex w-full flex-col gap-3 pt-2 pb-6 lg:mx-auto lg:max-w-2xl">
      <div className="flex flex-col items-center gap-4 rounded-large bg-content1 p-8 text-center">
        <h1 className="text-base font-bold">「みんなの公開デッキ」は提供を終了しました</h1>
        <div className="flex flex-col gap-2 text-sm leading-relaxed text-default-500">
          {/* 文と文のあいだを改行でつなぐと半角の空きが入るので、文ごとに span で並べる */}
          <p>
            <span>2026年12月25日をもって、デッキを公開して見せ合う「みんなの公開デッキ」の提供を終了しました。</span>
            <span>公開されていたデッキは、すべて非公開になっています。</span>
          </p>
          <p>
            <span>登録したデッキ・バージョン・対戦記録は、これまでどおりお使いいただけます。</span>
            <span>ご利用ありがとうございました。</span>
          </p>
        </div>
        <NextLink href="/" className="text-sm font-bold text-primary">
          バトレコのトップへ
        </NextLink>
      </div>
    </div>
  );
}
