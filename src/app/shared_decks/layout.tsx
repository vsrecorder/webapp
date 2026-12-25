import type { Metadata } from "next";

// /shared_decks 配下(提供の終了の案内と、無くなったページの 404)のタブの見出し。
// 404 の見出しを not-found.tsx だけに書くと、HTML には出るが、画面が動き出したあとに
// サイトの既定の見出しへ書き戻される(404 を投げたページ側の既定値で上書きされる)。
// 配下のどのページにも効くよう、ここに置く。検索結果からも外す。
export const metadata: Metadata = {
  title: "「みんなの公開デッキ」は提供を終了しました",
  description: "バトレコの「みんなの公開デッキ」は、2026年12月25日をもって提供を終了しました。",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
