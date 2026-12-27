import type { Metadata } from "next";

import { auth } from "@app/auth";
import { redirectToSignIn, type SearchParams } from "@app/utils/signInReturnServer";

import TemplateRecordById from "@app/components/templates/RecordById";

type Props = {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<SearchParams>;
};

// タブ・履歴・アクセス解析で画面を見分けられるよう、題名だけ持たせる(サイト名はルートの template が付ける)
export const metadata: Metadata = {
  title: "記録の詳細",
  // 本人の対戦記録を載せる非公開ページ
  robots: {
    index: false,
    follow: false,
  },
};

export default async function Page({ params, searchParams }: Props) {
  const session = await auth();
  const { id } = await params;
  if (!session) {
    redirectToSignIn(`/records/${encodeURIComponent(id)}`, await searchParams);
  }


  return <TemplateRecordById id={id} />;
}
