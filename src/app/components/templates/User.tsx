"use client";

import UserIdentityCard from "@app/components/organisms/User/UserIdentityCard";
import PlayerLinkCard from "@app/components/organisms/User/PlayerLinkCard";
import PushNotificationCard from "@app/components/organisms/User/PushNotificationCard";
import ApiTokenCard from "@app/components/organisms/User/ApiTokenCard";
import MyGymCard from "@app/components/organisms/MyGym/MyGymCard";
import BadgeGallery from "@app/components/organisms/Badge/BadgeGallery";
import EnvironmentBadgeGallery from "@app/components/organisms/Badge/EnvironmentBadgeGallery";
import DesignationPanel from "@app/components/organisms/Designation/DesignationPanel";
import { ApiTokenGetResponseType } from "@app/types/api_token";
import { ChampionshipSeriesType } from "@app/types/championship_series";

type Props = {
  id: string;
  // ページ(サーバ側)で取得済みの一覧。DesignationPanel / BadgeGallery はこの一覧から
  // 現在シーズンを決めてデータを取得するため、最初から揃った状態で渡す(users/page.tsx 参照)。
  championshipSeries: ChampionshipSeriesType[];
  // AI エージェント連携のアクセスキーの一覧。カードを出すかどうかが最初の描画で決まるよう、
  // ページ(サーバ側)で取って渡す。取れなかったときは null(カードが取り直す)
  apiTokens: ApiTokenGetResponseType | null;
  // その一覧をサーバが取った時刻(ミリ秒)。取れなかったときは null
  apiTokensFetchedAt: number | null;
  // AI エージェントの接続先(MCP エンドポイント)の URL
  mcpUrl: string;
};

export default function TemplateUser({
  id,
  championshipSeries,
  apiTokens,
  apiTokensFetchedAt,
  mcpUrl,
}: Props) {
  return (
    <div className="pt-3 pb-6 max-w-2xl mx-auto w-full flex flex-col gap-3">
      <UserIdentityCard userId={id} />
      <PlayerLinkCard />
      <MyGymCard />
      <PushNotificationCard />
      <ApiTokenCard initial={apiTokens} initialFetchedAt={apiTokensFetchedAt} mcpUrl={mcpUrl} />
      <DesignationPanel userId={id} championshipSeries={championshipSeries} />
      <BadgeGallery userId={id} championshipSeries={championshipSeries} />
      <EnvironmentBadgeGallery userId={id} />
    </div>
  );
}
