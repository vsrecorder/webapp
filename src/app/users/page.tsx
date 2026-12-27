import type { Metadata } from "next";
import { cookies } from "next/headers";

import { auth } from "@app/auth";
import { redirectToSignIn, type SearchParams } from "@app/utils/signInReturnServer";

import TemplateUser from "@app/components/templates/User";
import { MCP_URL_OPENED_PARAM, MCP_URL_OPENED_VALUE, mcpEndpointUrl } from "@app/utils/apiToken";
import { getApiTokensForPage } from "@app/utils/apiTokenServer";
import { PUSH_CARD_STATE_COOKIE, parsePushCardStateCookie } from "@app/utils/pushCardState";
import { getUserPageInitialData } from "@app/utils/userPageServer";

type Props = {
  searchParams: Promise<SearchParams>;
};

// タブ・履歴・アクセス解析で画面を見分けられるよう、題名だけ持たせる(サイト名はルートの template が付ける)
export const metadata: Metadata = {
  title: "トレーナー情報",
  // 本人の登録情報を載せる非公開ページ
  robots: {
    index: false,
    follow: false,
  },
};

export default async function Page({ searchParams }: Props) {
  const session = await auth();
  const params = await searchParams;
  if (!session) {
    redirectToSignIn("/users", params);
  }

  // AI エージェント連携のカードは、機能が無効でキーも無ければ何も出さない。出すかどうかを
  // 最初の描画で決めるために、一覧をここで取る(取れなければ null で、カードが取り直す)。
  // 取った時刻も渡す(取りたての一覧なら、カードはマウント直後の取り直しを省く)。
  //
  // 名前とユーザID・連携・Myジムのカードも、最初の描画から中身を出せるようにここで取る
  // (骨格から始めると、ページを読み直すたびにカードが一瞬骨格に戻ってちらつく。utils/userPageServer)。
  // 通知のカードは端末の状態で決まりサーバでは分からないので、前回の形を cookie から受け取る
  // (utils/pushCardState)。
  const [apiTokens, initialData, store] = await Promise.all([
    getApiTokensForPage(session.user.id),
    getUserPageInitialData(session.user.id),
    cookies(),
  ]);
  const pushCardState = parsePushCardStateCookie(store.get(PUSH_CARD_STATE_COOKIE)?.value);

  return (
    <TemplateUser
      id={session.user.id}
      apiTokens={apiTokens?.list ?? null}
      apiTokensFetchedAt={apiTokens?.fetchedAt ?? null}
      mcpUrl={mcpEndpointUrl(process.env.VSRECORDER_DOMAIN ?? "")}
      // 接続先の URL をブラウザで開いた人は、core-apiserver が ?from=mcp を付けてここへ送る
      openedMcpUrl={params[MCP_URL_OPENED_PARAM] === MCP_URL_OPENED_VALUE}
      initialData={initialData}
      pushCardState={pushCardState}
    />
  );
}
