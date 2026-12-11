"use client";

import UserIdentityCard from "@app/components/organisms/User/UserIdentityCard";
import PlayerLinkCard from "@app/components/organisms/User/PlayerLinkCard";
import PushNotificationCard from "@app/components/organisms/User/PushNotificationCard";
import ApiTokenCard from "@app/components/organisms/User/ApiTokenCard";
import MyGymCard from "@app/components/organisms/MyGym/MyGymCard";
import { ApiTokenGetResponseType } from "@app/types/api_token";

type Props = {
  id: string;
  // AI エージェント連携のアクセスキーの一覧。カードを出すかどうかが最初の描画で決まるよう、
  // ページ(サーバ側)で取って渡す。取れなかったときは null(カードが取り直す)
  apiTokens: ApiTokenGetResponseType | null;
  // その一覧をサーバが取った時刻(ミリ秒)。取れなかったときは null
  apiTokensFetchedAt: number | null;
  // AI エージェントの接続先(MCP エンドポイント)の URL
  mcpUrl: string;
};

/*
 * トレーナー情報のページ。名前とユーザIDのカードと、設定のパネルだけを並べる
 * (2026-12-12、運営者の指示)。
 *
 * 称号とランク・バッジはここに出さない(ダッシュボードの DesignationPanel・BadgeGallery にある)。
 */
export default function TemplateUser({ id, apiTokens, apiTokensFetchedAt, mcpUrl }: Props) {
  return (
    <div className="pt-3 pb-6 max-w-2xl mx-auto w-full flex flex-col gap-3">
      <UserIdentityCard userId={id} />
      <PushNotificationCard />
      <PlayerLinkCard />
      <ApiTokenCard initial={apiTokens} initialFetchedAt={apiTokensFetchedAt} mcpUrl={mcpUrl} />
      <MyGymCard />
    </div>
  );
}
