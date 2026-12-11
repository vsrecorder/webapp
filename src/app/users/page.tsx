import { auth } from "@app/auth";
import { redirectToSignIn, type SearchParams } from "@app/utils/signInReturnServer";

import TemplateUser from "@app/components/templates/User";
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

  // AI エージェント連携のカードは、機能が無効でキーも無ければ何も出さない。出すかどうかを
  // 最初の描画で決めるために、一覧をここで取る(取れなければ null で、カードが取り直す)。
  // 取った時刻も渡す(取りたての一覧なら、カードはマウント直後の取り直しを省く)。
  const apiTokens = await getApiTokensForPage(session.user.id);

  return (
    <TemplateUser
      id={session.user.id}
      apiTokens={apiTokens?.list ?? null}
      apiTokensFetchedAt={apiTokens?.fetchedAt ?? null}
      mcpUrl={mcpEndpointUrl(process.env.VSRECORDER_DOMAIN ?? "")}
    />
  );
}
