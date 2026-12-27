import PageWithFooter from "@app/components/templates/PageWithFooter";

// 使い方のページ(一覧と各ページ)の下に、サイト共通のフッターを置く
export default function Layout({ children }: { children: React.ReactNode }) {
  return <PageWithFooter>{children}</PageWithFooter>;
}
