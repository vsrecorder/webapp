"use client";

import FixedTabBarSkeleton from "@app/components/molecules/Skeleton/FixedTabBarSkeleton";
import { CITYLEAGUE_TAB_BAR_POSITION } from "@app/components/organisms/Cityleague/cityleagueListLayout";
import CityleagueResultsSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultsSkeleton";
import { useClientValue } from "@app/hooks/useClientValue";
import {
  CITYLEAGUE_TABS,
  CITYLEAGUE_TAB_TITLES,
  CityleagueTab,
  cityleagueTabToLeagueType,
} from "@app/utils/cityleagueListPrefs";
import { readCityleagueSelectedTab } from "@app/utils/cityleagueSelectedTab";

type Props = {
  // サーバ(loading.tsx)が cookie から読んだ値。サーバ描画とハイドレーションで使う
  initialTab: CityleagueTab;
  // 過去の結果を探す軸チップ。データに依存しないので、骨格ではなく実体をそのまま受け取る
  browseSection: React.ReactNode;
};

const TAB_LABELS = CITYLEAGUE_TABS.map((tab) => CITYLEAGUE_TAB_TITLES[tab]);

/*
 * シティリーグ結果一覧(templates/CityleagueResults)の骨格。
 *
 * クライアント部品なのは、アプリの中の移動では先読みした時点の cookie で描かれた骨格が
 * 出るため。ブラウザで読み直して、いま選んでいるタブに合わせる(RecordListPageSkeleton と同じ)。
 */
export default function CityleagueListPageSkeleton({ initialTab, browseSection }: Props) {
  const tab = useClientValue(readCityleagueSelectedTab, initialTab);

  return (
    <>
      <div className="pt-12 w-full">
        <FixedTabBarSkeleton
          labels={TAB_LABELS}
          selectedIndex={CITYLEAGUE_TABS.indexOf(tab)}
          positionClassName={CITYLEAGUE_TAB_BAR_POSITION}
        />
      </div>

      {browseSection}

      {/* 実ページはリーグ種別ごとに並べて hidden で出し分けるが、
          見えているのは常に1つなので骨格も1つでよい。 */}
      <div className="w-full">
        <CityleagueResultsSkeleton leagueType={cityleagueTabToLeagueType(tab)} />
      </div>
    </>
  );
}
