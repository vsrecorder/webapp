import DeckUnavailable from "@app/components/organisms/Deck/DeckUnavailable";

// デッキ詳細で notFound() したときの表示(他人のデッキ・削除済み・存在しない ID)。
// 既定の 404 ページは英語でサイトの導線も無いので、デッキ一覧へ戻れる表示にする
export default function NotFound() {
  return <DeckUnavailable />;
}
