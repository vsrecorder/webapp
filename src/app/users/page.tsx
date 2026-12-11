import { auth } from "@app/auth";
import { redirectToSignIn, type SearchParams } from "@app/utils/signInReturnServer";

import TemplateUser from "@app/components/templates/User";
import { getAllChampionshipSeries } from "@app/utils/championshipSeriesServer";
import { mcpEndpointUrl } from "@app/utils/apiToken";
import { getApiTokensForPage } from "@app/utils/apiTokenServer";

type Props = {
  searchParams: Promise<SearchParams>;
};

export default async function Page({ searchParams }: Props) {
  const session = await auth();
  if (!session) {
    redirectToSignIn("/users", await searchParams);
  }

  // 称号とランク・バッジのパネルは、渡された一覧から現在シーズンを決めてデータを取得する。
  // クライアント側で後から取得すると初回は season 未指定で取得してから取り直す二度手間になるため、
  // ここで取得して最初から揃った状態で渡す(championshipSeriesServer.ts 参照)。
  // 取得できなくても各パネルは season 未指定(バックエンド既定=現在シーズン)で動くので、空で続行する。
  //
  // AI エージェント連携のカードは、機能が無効でキーも無ければ何も出さない。出すかどうかを
  // 最初の描画で決めるために、一覧もここで取る(取れなければ null で、カードが取り直す)。
  // 取った時刻も渡す(取りたての一覧なら、カードはマウント直後の取り直しを省く)。
  // 2つは互いに依らないので並べて待つ。
  const [championshipSeries, apiTokens] = await Promise.all([
    getAllChampionshipSeries().catch(() => []),
    getApiTokensForPage(session.user.id),
  ]);

  return (
    <TemplateUser
      id={session.user.id}
      championshipSeries={championshipSeries}
      apiTokens={apiTokens?.list ?? null}
      apiTokensFetchedAt={apiTokens?.fetchedAt ?? null}
      mcpUrl={mcpEndpointUrl(process.env.VSRECORDER_DOMAIN ?? "")}
    />
  );
}
