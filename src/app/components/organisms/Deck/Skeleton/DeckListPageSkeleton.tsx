"use client";

import { useSyncExternalStore } from "react";

import FloatingButtonClearance from "@app/components/atoms/Floating/FloatingButtonClearance";
import {
  DeckListEmptyArchived,
  DeckListEmptyInUse,
} from "@app/components/organisms/Deck/DeckListEmpty";
import DeckViewToggleBar from "@app/components/organisms/Deck/DeckViewToggleBar";
import DeckListFilterBarSkeleton from "@app/components/organisms/Deck/Filter/DeckListFilterBarSkeleton";
import { DECK_LIST_HEADER_STACK } from "@app/components/organisms/Deck/Filter/deckListFilterBarLayout";
import {
  DeckCardSkeletons,
  DeckViewToggleSkeleton,
} from "@app/components/organisms/Deck/Skeleton/DeckCardSkeleton";
import { useDeckListShape } from "@app/hooks/useDeckListShape";
import { useDeckListView } from "@app/hooks/useDeckListView";
import { DecksTab, readDecksInitialTab } from "@app/utils/decksSelectedTab";
import { DeckListSort, readDeckListSort } from "@app/utils/deckListSort";

// 選択中タブは cookie に保存されていて、この骨格を表示している間には変わらない
const subscribeNoop = () => () => {};

type Props = {
  // サーバ(loading.tsx)が cookie から読んだ値。サーバ描画とハイドレーションで使う
  initialTab: DecksTab;
  // 前に開いたときの一覧の形(utils/deckListPrefs の DECK_LIST_SHAPE_COOKIE の値)
  initialShape?: string;
  // サーバ(loading.tsx)が cookie から読んだ並び順(並び順のボタンの骨格の幅を合わせる)
  initialSort?: DeckListSort;
};

/*
 * デッキ一覧(templates/Decks)の骨格。「(状態切替＋表示切替)＋デッキ一覧」の
 * 枠を実体と同じ並び・同じ余白で出す。
 *
 * 表示モード・タブ・前に開いたときの形(枚数と、デッキコードの有無)に合わせる。形が分から
 * なければ、デッキコードのあるデッキがリスト5件・ギャラリー2件ある形にする。
 * クライアント部品なのは、アプリの中の移動では先読みした時点の cookie で描かれた骨格が
 * 出るため。ブラウザで読み直して、いまの値に合わせる。
 */
export default function DeckListPageSkeleton({ initialTab, initialShape, initialSort = "" }: Props) {
  const view = useDeckListView();
  // 直前まで開いていたタブ(利用中/アーカイブ済み)。実体(TemplateDecks)と同じ規則で決める
  const tab = useSyncExternalStore(subscribeNoop, readDecksInitialTab, () => initialTab);
  const shape = useDeckListShape(initialShape);
  // 並び順(ボタンに出す名前の長さが並び順で違う)。タブと同じく、ブラウザで読み直す
  const sort = useSyncExternalStore(subscribeNoop, readDeckListSort, () => initialSort);

  const hasCodes = tab === "inuse" ? shape.inuse : shape.archived;
  const isEmpty = hasCodes?.length === 0;
  // デッキが1つも無い人には、状態切替のバーもフローティングボタンも出ない(実体の hideTabs)
  const hideTabs = tab === "inuse" && isEmpty && shape.hasArchived !== true;

  return (
    // 上の余白は実体(templates/Decks)と同じ pt-2。利用中/アーカイブ済みは固定タブではなく、
    // 下の表示切替バーの中に入る
    <div className="pt-2 w-full">
      <div className="pt-2 lg:pb-6 lg:max-w-4xl lg:mx-auto">
        {/* 実体(Decks)と同じ骨格で包む。space-y-3 と pb-3 まで揃えないと、
            実データに切り替わった瞬間に一覧全体が縦へずれる。 */}
        <div className="flex flex-col items-center space-y-3 pb-3">
          {/* リスト/ギャラリー表示の切り替えトグル。実体と同じ「固定バー＋空き枠」の
              骨格(DeckViewToggleBar)を共有し、切り替え時にバーが跳ばないようにする。 */}
          {!hideTabs && (
            <DeckViewToggleBar>
              {/* 実体(templates/Decks の header)と同じ2段。1段目が状態切替・表示切替、2段目が絞り込み */}
              <div className={DECK_LIST_HEADER_STACK}>
                {/* 0件のときは表示切替(右半分)が出ず、状態切替だけになる */}
                <div className={isEmpty ? "w-1/2 pr-[3px]" : "w-full"}>
                  <DeckViewToggleSkeleton />
                </div>
                <DeckListFilterBarSkeleton sort={sort} />
              </div>
            </DeckViewToggleBar>
          )}

          {isEmpty ? (
            tab === "inuse" ? (
              <DeckListEmptyInUse skeleton />
            ) : (
              <DeckListEmptyArchived skeleton />
            )
          ) : (
            <div
              className={`grid w-full ${
                view === "gallery"
                  ? "gap-4 grid-cols-1 lg:grid-cols-2 lg:gap-x-6"
                  : "gap-3 grid-cols-1"
              }`}
            >
              {/* ★ボタンは利用中のデッキにだけ出る(アーカイブ済みでは出ない)。
                  直前のタブがアーカイブ済みなら★なしの骨格にする。
                  高さは★の有無によらず同じなので、外しても一覧は跳ねない */}
              <DeckCardSkeletons
                view={view}
                withFavorite={tab === "inuse"}
                hasCodes={hasCodes}
              />
            </div>
          )}
        </div>

        {/* 実ページと同じく、溢れたときだけ下部クリアランスを出す */}
        {!hideTabs && <FloatingButtonClearance />}
      </div>
    </div>
  );
}
