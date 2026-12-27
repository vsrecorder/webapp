import PageWithFooter from "@app/components/templates/PageWithFooter";

// 大会結果のページ(一覧・ハブ・個別・大型大会)の下に、サイト共通のフッターを置く。
// 骨格(loading.tsx)より外側なので、本文を待っているあいだも出ている
export default function CityleagueResultsLayout({ children }: { children: React.ReactNode }) {
  return <PageWithFooter>{children}</PageWithFooter>;
}
