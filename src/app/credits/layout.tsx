import PageWithFooter from "@app/components/templates/PageWithFooter";

// 規約類のページの下に、サイト共通のフッターを置く(以前はロゴのほかにリンクが1本も無かった)
export default function Layout({ children }: { children: React.ReactNode }) {
  return <PageWithFooter>{children}</PageWithFooter>;
}
