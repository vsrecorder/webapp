import type { Metadata } from "next";

import { auth } from "@app/auth";
import { redirectToSignIn, type SearchParams } from "@app/utils/signInReturnServer";

import TemplateCalendar from "@app/components/templates/Calendar";

type Props = {
  searchParams: Promise<SearchParams>;
};

// タブ・履歴・アクセス解析で画面を見分けられるよう、題名だけ持たせる(サイト名はルートの template が付ける)
export const metadata: Metadata = {
  title: "活動ログのカレンダー",
  // 本人の活動ログを載せる非公開ページ
  robots: {
    index: false,
    follow: false,
  },
};

// 本人の活動ログを表示する非公開ページのため、他の会員向けページ(records/decks/users)と
// 同じく説明文や固有の OGP は持たせず、sitemap にも載せない。
export default async function Page({ searchParams }: Props) {
  const session = await auth();
  if (!session) {
    redirectToSignIn("/calendar", await searchParams);
  }

  return <TemplateCalendar userId={session.user.id} />;
}
