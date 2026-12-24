"use client";

import { useSearchParams } from "next/navigation";

import FloatingButtonClearance from "@app/components/atoms/Floating/FloatingButtonClearance";
import FixedTabBarSkeleton from "@app/components/molecules/Skeleton/FixedTabBarSkeleton";
import RecordListFilterBarSkeleton from "@app/components/organisms/Record/Filter/RecordListFilterBarSkeleton";
import { RECORDS_TAB_BAR_POSITION } from "@app/components/organisms/Record/Filter/recordListFilterBarLayout";
import RecordListEmpty from "@app/components/organisms/Record/RecordListEmpty";
import { RecordCardSkeletons } from "@app/components/organisms/Record/Skeleton/RecordCardSkeleton";
import { useClientValue } from "@app/hooks/useClientValue";
import { useRecordListShape } from "@app/hooks/useRecordListShape";
import { parseRecordListFilter, recordListFilterKey } from "@app/utils/recordListFilter";
import { RECORDS_TABS, RECORDS_TAB_TITLES, RecordsTab } from "@app/utils/recordListPrefs";
import { readRecordsSelectedTab } from "@app/utils/recordsSelectedTab";

type Props = {
  // サーバ(loading.tsx)が cookie から読んだ値。サーバ描画とハイドレーションで使う
  initialTab: RecordsTab;
  // 前に開いたときの一覧の形(utils/recordListPrefs の RECORD_LIST_SHAPE_COOKIE の値)
  initialShape?: string;
};

const TAB_LABELS = RECORDS_TABS.map((tab) => RECORDS_TAB_TITLES[tab]);

/*
 * 記録一覧(templates/Records)の骨格。「上部固定タブ＋絞り込みバー＋記録カード一覧」の枠を
 * 実体と同じ並び・同じ余白で出す。
 *
 * 選択中のタブと、前に開いたときの形(枚数・月の区切り・種別)に合わせる。形が分からないときと、
 * 絞り込みの条件付きで開いたとき(条件ごとの形は覚えていない)は、既定の枚数を並べる。
 * クライアント部品なのは、アプリの中の移動では先読みした時点の cookie で描かれた骨格が
 * 出るため。ブラウザで読み直して、いまの値に合わせる(DeckListPageSkeleton と同じ)。
 */
export default function RecordListPageSkeleton({ initialTab, initialShape }: Props) {
  const tab = useClientValue(readRecordsSelectedTab, initialTab);
  const shape = useRecordListShape(initialShape);
  const searchParams = useSearchParams();
  const isFiltered =
    recordListFilterKey(parseRecordListFilter((key) => searchParams.get(key))) !== "";

  const cards = isFiltered ? null : shape[tab];
  const isEmpty = cards?.length === 0;
  // 記録が1件も無い人には、絞り込みバーが出ない(実体の allEmpty)
  const hideFilterBar = tab === "all" && isEmpty;

  return (
    <>
      <div className="pt-12 w-full">
        <FixedTabBarSkeleton
          labels={TAB_LABELS}
          selectedIndex={RECORDS_TABS.indexOf(tab)}
          positionClassName={RECORDS_TAB_BAR_POSITION}
        />
      </div>

      {!hideFilterBar && <RecordListFilterBarSkeleton />}

      <div className="w-full pt-2 lg:pb-6 lg:max-w-4xl lg:mx-auto">
        <div className="flex flex-col items-center space-y-3 pb-3">
          {isEmpty && <RecordListEmpty eventType={tab} skeleton />}

          {/* 実体は0件でも空のグリッドを置く(上の余白ぶんページが長くなる)ので、同じに揃える */}
          <div className="grid grid-cols-1 w-full gap-3 lg:grid-cols-2 lg:gap-x-6">
            {!isEmpty && (
              <RecordCardSkeletons desktopColumns={2} eventType={tab} cards={cards} />
            )}
          </div>
        </div>
      </div>

      {/* 実ページと同じく、溢れたときだけ下部クリアランスを出す */}
      <FloatingButtonClearance />
    </>
  );
}
