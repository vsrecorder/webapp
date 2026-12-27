import PageWithFooter from "@app/components/templates/PageWithFooter";

// 対戦環境分析のページの下に、サイト共通のフッターを置く
export default function Layout({ children }: { children: React.ReactNode }) {
  return <PageWithFooter>{children}</PageWithFooter>;
}
