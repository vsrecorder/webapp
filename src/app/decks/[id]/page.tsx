import { notFound } from "next/navigation";

import { auth } from "@app/auth";
import { redirectToSignIn, type SearchParams } from "@app/utils/signInReturnServer";

import TemplateDeckById from "@app/components/templates/DeckById";
import { getDeckDetailInitialData } from "@app/utils/deckDetailServer";
import { isValueMeterEnabled } from "@app/utils/featureFlags";

type Props = {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<SearchParams>;
};

export default async function Page({ params, searchParams }: Props) {
  const session = await auth();
  const { id } = await params;
  if (!session) {
    redirectToSignIn(`/decks/${encodeURIComponent(id)}`, await searchParams);
  }

  const valueMeterEnabled = isValueMeterEnabled();

  // デッキ本体・戦績・きずな・環境平均はサーバで取って HTML に載せる(デッキ一覧と同じ型)。
  // クライアントで取ると、ばらばらに届くたびに対戦成績まわりの高さが変わって下がずれる。
  // 取れなければクライアントが取り直す
  const initial = await getDeckDetailInitialData(session.user.id, id, valueMeterEnabled);

  // 他人のデッキ・削除済み・存在しない ID は「このデッキは表示できません」(not-found.tsx)
  if (initial.deckUnavailable) {
    notFound();
  }

  return (
    <TemplateDeckById
      id={id}
      valueMeterEnabled={valueMeterEnabled}
      initial={initial}
      // 「ページのURLをコピー」に出す URL のオリジン。サーバ描画の時点から完全な URL を出す
      siteOrigin={`https://${process.env.VSRECORDER_DOMAIN}`}
    />
  );
}
