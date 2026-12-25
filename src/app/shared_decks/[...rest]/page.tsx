import { notFound } from "next/navigation";

// みんなの公開デッキの個別ページ(/shared_decks/{id})と投稿者ページ(/shared_decks/users/{id})が
// あった URL。提供の終了(2026-12-25)でどちらも無くなったので、404 で返す
// (本文は同じ階層の not-found.tsx が出す、提供の終了の案内)。
//
// loading.tsx は置かない。Suspense 境界があると応答が 200 で流れ始めてから「見つからない」に
// なり、検索エンジンにはページが残っているように見える。
export default function Page(): never {
  notFound();
}
