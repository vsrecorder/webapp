"use client";

import DeckById from "@app/components/organisms/Deck/DeckById";

import { DeckDetailInitialDataType } from "@app/types/deck";

type Props = {
  id: string;
  // 施策E-3「価値メーター」の表示可否（サーバーから受け取り、そのまま流す）。
  valueMeterEnabled?: boolean;
  // サーバで取った初期データ(デッキ本体・戦績・きずな・環境平均)。無ければクライアントで取る
  initial?: DeckDetailInitialDataType;
  // サイトのオリジン(https://ドメイン)。「ページのURLをコピー」の表示に使う
  siteOrigin?: string;
};

export default function TemplateDeckById({ id, valueMeterEnabled, initial, siteOrigin }: Props) {
  return (
    <DeckById
      id={id}
      valueMeterEnabled={valueMeterEnabled}
      initial={initial}
      siteOrigin={siteOrigin}
    />
  );
}
