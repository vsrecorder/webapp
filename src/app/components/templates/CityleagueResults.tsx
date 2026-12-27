"use client";

import { useEffect, useRef, useState } from "react";

import { Tab } from "@heroui/react";

import { Tabs } from "@app/components/atoms/AppTabs";

import ScrollUpFloating from "@app/components/atoms/Floating/ScrollUpFloating";

import CityleagueResults from "@app/components/organisms/Cityleague/CityleagueResults";
import { CITYLEAGUE_TAB_BAR_POSITION } from "@app/components/organisms/Cityleague/cityleagueListLayout";

import {
  CITYLEAGUE_TAB_TITLES,
  CityleagueTab,
  DEFAULT_CITYLEAGUE_TAB,
  cityleagueTabToLeagueType,
} from "@app/utils/cityleagueListPrefs";
import { CityleagueListInitialData } from "@app/utils/cityleagueListServer";
import { readCityleagueSelectedTab, writeCityleagueSelectedTab } from "@app/utils/cityleagueSelectedTab";
import { useClientValue } from "@app/hooks/useClientValue";
import { TOP_CHROME } from "@app/utils/headerBar";
import { TAB_PILL_UNTIL_MEASURED } from "@app/utils/tabPill";

type Props = {
  // 過去の結果を探す軸チップ。サーバコンポーネントのまま受け取るため、props で差し込む。
  // タブが fixed で画面上部に固定されているため、タブの下（スクロール領域の先頭）に置く。
  browseSection?: React.ReactNode;
  // 個別ページへのリンク集。上のタブは結果をその場に展開するだけでリンクを持たないため、
  // 個別ページへの導線をここで補う。タブの表示を邪魔しないよう末尾に置く。
  latestSection?: React.ReactNode;
  // サーバで取った initialTab のタブの1ページ目。無ければクライアントで取る
  initial?: CityleagueListInitialData | null;
  // サーバが cookie から読んだ選択中タブ(cityleagueListPrefs)。initial はこのタブのぶん。
  // 使い回されたサーバ描画では、いま選んでいるタブと違うことがある(下の startTab)
  initialTab?: CityleagueTab;
};

export default function TemplateCityleagueResults({
  browseSection,
  latestSection,
  initial,
  initialTab = DEFAULT_CITYLEAGUE_TAB,
}: Props) {
  /*
   * 選択中のタブ。サーバ描画とハイドレーションでは、サーバが cookie から読んだタブ(cookie に
   * 無ければオープンリーグ)から始める。以前は sessionStorage からマウント後に復元していたので、
   * 別のタブを選んでいた人にはオープンリーグの結果が一瞬出てから切り替わって見えていた。
   *
   * アプリの中の移動で現れたときは、ブラウザの cookie を読み直したタブから始める。ルーターは
   * 前に開いたときのサーバ描画を使い回す(ブラウザの戻る、または離れてすぐ開き直したとき)ので、
   * その間にタブを切り替えていると initialTab は古く、オープンリーグに戻って見えていた。
   */
  const startTab = useClientValue(readCityleagueSelectedTab, initialTab);
  const [selectedKey, setSelectedKey] = useState<CityleagueTab>(startTab);

  /*
   * 一度でも選んだタブ。選んだタブの一覧(CityleagueResults)だけをマウントし、
   * 以後は hidden で残す。
   *
   * 以前は3タブぶんを最初から全部マウントしていたので、見ていないタブの取得
   * (結果＋その日の公式イベント)が初回表示に同時に走っていた(本番の実測でも
   * 結果APIと公式イベントAPIが常に3本ずつ飛んでいた)。開いたタブだけ取れば初回は
   * 1タブぶんで済み、一度開いたタブは残すので切り替えの体感は変わらない
   * (スクロール位置・読み込んだページも保たれる)。
   */
  const [mountedTabs, setMountedTabs] = useState<ReadonlySet<CityleagueTab>>(
    () => new Set([startTab]),
  );

  // タブごとのスクロール位置を保存
  const scrollPositions = useRef<Record<CityleagueTab, number>>({
    league_type_1: 0,
    league_type_3: 0,
    league_type_2: 0,
  });

  const handleSelectionChange = (key: React.Key) => {
    const tab = key as CityleagueTab;

    // 切り替え前のスクロール位置を保存
    scrollPositions.current[selectedKey] = window.scrollY;

    // リロード後もサーバ描画の時点から同じタブで描けるように保存する
    writeCityleagueSelectedTab(tab);

    setSelectedKey(tab);
    setMountedTabs((prev) => (prev.has(tab) ? prev : new Set(prev).add(tab)));
  };

  // 一覧の本体。マウント済みのタブだけを出し、選択されていないものは hidden で残す。
  // 3つで固定なので、配列にせず並べて置く。
  const renderTab = (tab: CityleagueTab) =>
    mountedTabs.has(tab) ? (
      <div className="w-full" hidden={selectedKey !== tab}>
        <CityleagueResults
          league_type={cityleagueTabToLeagueType(tab)}
          initial={tab === initialTab ? initial : undefined}
          scheduleContext={initial}
          isActive={selectedKey === tab}
        />
      </div>
    ) : null;

  // スクロール位置を当てたタブ。初回マウントでは当てないための前回値
  const restoredKeyRef = useRef<CityleagueTab>(selectedKey);

  // タブ切り替え後にスクロール復元。
  // 初回マウントでは何もしない(ページ表示時の位置は useScrollResetOnNavigation 側が決める。
  // 一覧からモーダル/詳細へ入って戻ったときの対象カードへの移動も、ここで上書きしない)
  useEffect(() => {
    if (restoredKeyRef.current === selectedKey) return;
    restoredKeyRef.current = selectedKey;

    window.scrollTo({
      top: scrollPositions.current[selectedKey],
      behavior: "auto",
    });
  }, [selectedKey]);

  return (
    <>
      <ScrollUpFloating />
      <div className="pt-12 w-full">
        <Tabs
          fullWidth
          size="md"
          selectedKey={selectedKey}
          onSelectionChange={handleSelectionChange}
          className={`fixed z-50 ${TOP_CHROME} ${CITYLEAGUE_TAB_BAR_POSITION} pl-1 pr-1`}
          classNames={{
            cursor: "",
            tab: `h-8 ${TAB_PILL_UNTIL_MEASURED}`,
            tabList: "",
            tabContent: "font-bold",
          }}
          /*
            HeroUI(React Aria)の Tabs は children をコレクションとして読み、<Tab> を
            そのままは描画しない。そのため開発時に「Each child in a list should have a
            unique key prop」が出るが、これはこの改修より前から出ているもので
            (改修前の HEAD を dev で動かして同じ警告を確認済み)、map をやめても消えない。
          */
        >
          <Tab key="league_type_1" title={CITYLEAGUE_TAB_TITLES.league_type_1} />
          <Tab key="league_type_3" title={CITYLEAGUE_TAB_TITLES.league_type_3} />
          <Tab key="league_type_2" title={CITYLEAGUE_TAB_TITLES.league_type_2} />
        </Tabs>
      </div>

      {browseSection}

      {renderTab("league_type_1")}
      {renderTab("league_type_3")}
      {renderTab("league_type_2")}

      {latestSection}
    </>
  );
}
