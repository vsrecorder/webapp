"use client";

import UserIdentityCard from "@app/components/organisms/User/UserIdentityCard";
import PlayerLinkCard from "@app/components/organisms/User/PlayerLinkCard";
import PushNotificationCard from "@app/components/organisms/User/PushNotificationCard";
import ApiTokenCard from "@app/components/organisms/User/ApiTokenCard";
import MyGymCard from "@app/components/organisms/MyGym/MyGymCard";
import { ApiTokenGetResponseType } from "@app/types/api_token";
import type { PushCardState } from "@app/utils/pushCardState";
import type { UserPageInitialDataType } from "@app/utils/userPageServer";

type Props = {
  id: string;
  // AI エージェント連携のアクセスキーの一覧。カードを出すかどうかが最初の描画で決まるよう、
  // ページ(サーバ側)で取って渡す。取れなかったときは null(カードが取り直す)
  apiTokens: ApiTokenGetResponseType | null;
  // その一覧をサーバが取った時刻(ミリ秒)。取れなかったときは null
  apiTokensFetchedAt: number | null;
  // AI エージェントの接続先(MCP エンドポイント)の URL
  mcpUrl: string;
  // 接続先の URL をブラウザで開いて送られてきたか(URL の ?from=mcp。ApiTokenCard が説明を出す)
  openedMcpUrl?: boolean;
  // 名前とユーザID・連携・Myジムのカードが最初に出す値(ページがサーバで取る)。
  // 渡さないと、各カードが骨格から始めて自分で取る
  initialData?: UserPageInitialDataType;
  // 通知のカードを前回この端末で出した形(cookie)。無ければ null
  pushCardState?: PushCardState | null;
};

/*
 * トレーナー情報のページ。名前とユーザIDのカードと、設定のパネルだけを並べる
 * (2026-12-12、運営者の指示)。
 *
 * 称号とランク・バッジはここに出さない(ダッシュボードの DesignationPanel・BadgeGallery にある)。
 */
export default function TemplateUser({
  id,
  apiTokens,
  apiTokensFetchedAt,
  mcpUrl,
  openedMcpUrl = false,
  initialData,
  pushCardState = null,
}: Props) {
  const fetchedAt = initialData?.fetchedAt ?? null;

  return (
    <div className="pt-3 pb-6 max-w-2xl mx-auto w-full flex flex-col gap-3">
      <UserIdentityCard userId={id} initial={initialData?.user} initialFetchedAt={fetchedAt} />
      <PushNotificationCard initialState={pushCardState} />
      <PlayerLinkCard initial={initialData?.userPlayer} initialFetchedAt={fetchedAt} />
      <ApiTokenCard
        initial={apiTokens}
        initialFetchedAt={apiTokensFetchedAt}
        mcpUrl={mcpUrl}
        openedMcpUrl={openedMcpUrl}
      />
      <MyGymCard initial={initialData?.myGyms} initialFetchedAt={fetchedAt} />
    </div>
  );
}
