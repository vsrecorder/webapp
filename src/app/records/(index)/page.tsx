import type { Metadata } from "next";
import { cookies } from "next/headers";

import { auth } from "@app/auth";
import { redirectToSignIn, type SearchParams } from "@app/utils/signInReturnServer";

import TemplateRecords from "@app/components/templates/Records";

import { RECORDS_SELECTED_TAB_COOKIE, parseRecordsTab } from "@app/utils/recordListPrefs";
import { getRecordsInitialData } from "@app/utils/recordListServer";
import {
  parseRecordListFilterFromSearchParams,
  recordListFilterKey,
} from "@app/utils/recordListFilter";

type Props = {
  searchParams: Promise<SearchParams>;
};

// タブ・履歴・アクセス解析で画面を見分けられるよう、題名だけ持たせる(サイト名はルートの template が付ける)
export const metadata: Metadata = {
  title: "記録一覧",
  // 本人の対戦記録を並べる非公開ページ
  robots: {
    index: false,
    follow: false,
  },
};

export default async function Page({ searchParams }: Props) {
  const session = await auth();
  const params = await searchParams;
  if (!session) {
    redirectToSignIn("/records", params);
  }

  // 選択中タブは cookie に保存されている(recordListPrefs)。サーバ描画の時点でそのタブで描き、
  // ハイドレーション後に一覧が切り替わって見えないようにする
  const store = await cookies();
  const tab = parseRecordsTab(store.get(RECORDS_SELECTED_TAB_COOKIE)?.value) ?? "all";

  // そのタブの1ページ目を、カードの周辺情報(デッキ・イベント・対戦の集計)ごとサーバで取って
  // HTML に載せる(デッキ一覧と同じ型)。クライアントで取るとハイドレーション後の往復ぶん
  // 表示が遅れる。取れなければクライアントが取り直す
  // 絞り込みの条件は URL に持たせている(utils/recordListFilter)。1ページ目もその条件で取る
  const filter = parseRecordListFilterFromSearchParams(params);
  const initial = await getRecordsInitialData(session.user.id, tab, recordListFilterKey(filter));

  return (
    <TemplateRecords
      initial={initial}
      initialTab={tab}
      initialFilter={filter}
      userId={session.user.id}
    />
  );
}
