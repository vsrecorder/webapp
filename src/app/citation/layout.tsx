import PageWithFooter from "@app/components/templates/PageWithFooter";

// 規約類のページと同じく、下にサイト共通のフッターを置く
export default function Layout({ children }: { children: React.ReactNode }) {
  return <PageWithFooter>{children}</PageWithFooter>;
}
