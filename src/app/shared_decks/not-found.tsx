import TemplateSharedDecksClosed from "@app/components/templates/SharedDecksClosed";

// /shared_decks 配下の、無くなったページ(個別ページ・投稿者ページ)の 404 の本文。
// アプリ全体の「ページが見つかりません」の代わりに、提供の終了の案内を出す。
// タブの見出しは、同じ階層の layout.tsx にある。
export default function NotFound() {
  return <TemplateSharedDecksClosed />;
}
