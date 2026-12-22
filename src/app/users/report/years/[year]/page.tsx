import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { auth } from "@app/auth";
import { redirectToSignIn, type SearchParams } from "@app/utils/signInReturnServer";

import TemplateUserReport from "@app/components/templates/UserReport";
import { isValidReportYear, yearLabel } from "@app/utils/year";

type Props = {
  params: Promise<{
    // 暦年 "YYYY"
    year: string;
  }>;
  searchParams: Promise<SearchParams>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { year } = await params;

  return {
    title: isValidReportYear(year) ? `${yearLabel(year)}のバトルレポート` : "バトルレポート",
    // 本人の戦績だけを載せる非公開ページ
    robots: {
      index: false,
      follow: false,
    },
  };
}

// 年のバトルレポート。1月1日〜12月31日の記録をまとめる
export default async function Page({ params, searchParams }: Props) {
  const session = await auth();
  const { year } = await params;
  if (!session) {
    redirectToSignIn(`/users/report/years/${encodeURIComponent(year)}`, await searchParams);
  }

  // "20xx" 以外や来年以降の値でAPIを叩きに行かせない
  if (!isValidReportYear(year)) {
    notFound();
  }

  // 期間を移動したときにカードや取得済みデータを持ち越さないよう、期間ごとに作り直す
  return (
    <TemplateUserReport
      key={`year-${year}`}
      userId={session.user.id}
      period={{ kind: "year", year }}
    />
  );
}
