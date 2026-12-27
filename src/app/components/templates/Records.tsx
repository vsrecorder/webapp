"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Tab } from "@heroui/react";

import { Tabs } from "@app/components/atoms/AppTabs";

import ScrollUpFloating from "@app/components/atoms/Floating/ScrollUpFloating";
import FloatingButtonClearance from "@app/components/atoms/Floating/FloatingButtonClearance";
import CreateRecordFloating from "@app/components/atoms/Floating/CreateRecordFloating";

import Records from "@app/components/organisms/Record/Records";
import RecordListFilterBar from "@app/components/organisms/Record/Filter/RecordListFilterBar";
import {
  RECORD_LIST_FILTER_BAR_COLUMN,
  RECORDS_TAB_BAR_POSITION,
} from "@app/components/organisms/Record/Filter/recordListFilterBarLayout";

import { RecordGetResponseType } from "@app/types/record";
import { RECORDS_TABS, RECORDS_TAB_TITLES, RecordsTab } from "@app/utils/recordListPrefs";
import { readRecordsSelectedTab, writeRecordsSelectedTab } from "@app/utils/recordsSelectedTab";
import { TAB_PILL_UNTIL_MEASURED } from "@app/utils/tabPill";
import { TOP_CHROME } from "@app/utils/headerBar";
import { EMPTY_RECORD_LIST_FILTER, RecordListFilter, recordListFilterKey } from "@app/utils/recordListFilter";
import { useClientValue } from "@app/hooks/useClientValue";
import { useRecordListFilterInUrl } from "@app/hooks/useRecordListFilterInUrl";
import { useRecordListTotals } from "@app/hooks/useRecordListTotals";

// 条件を変えたあと、一覧の先頭へ戻す
function scrollToTop() {
  window.scrollTo({ top: 0, behavior: "auto" });
}

type Props = {
  // サーバで取った initialTab のタブの1ページ目。無ければクライアントで取る
  initial?: RecordGetResponseType | null;
  // サーバが cookie から読んだ選択中タブ(recordListPrefs)。initial はこのタブの一覧。
  // 使い回されたサーバ描画では、いま選んでいるタブと違うことがある(下の startTab)
  initialTab?: RecordsTab;
  // URL のクエリから読んだ絞り込みの条件。initial はこの条件での一覧
  initialFilter?: RecordListFilter;
  // ログイン中の利用者(絞り込みの選択肢の取得に使う)
  userId: string;
};

export default function TemplateRecords({
  initial,
  initialTab = "all",
  initialFilter = EMPTY_RECORD_LIST_FILTER,
  userId,
}: Props) {
  /*
   * 選択中のタブ。サーバ描画とハイドレーションでは、サーバが cookie から読んだタブ(cookie に
   * 無ければ「すべて」)から始める。以前は sessionStorage からマウント後に復元していたので、
   * 別のタブを選んでいた人には「すべて」の一覧が一瞬出てから切り替わって見えていた。
   *
   * アプリの中の移動で現れたときは、ブラウザの cookie を読み直したタブから始める。ルーターが
   * 使い回すサーバ描画では initialTab が古く、離れる前に選んだタブが「すべて」などに戻って
   * 見えていた(templates/CityleagueResults と同じ)。
   */
  const startTab = useClientValue(readRecordsSelectedTab, initialTab);
  const [selectedKey, setSelectedKey] = useState<RecordsTab>(startTab);
  /*
   * 一度でも選んだタブ。選んだタブの一覧(Records)だけをマウントし、以後は hidden で残す。
   *
   * 以前は4タブぶんを最初から全部マウントしていたので、見ていないタブの取得
   * (一覧＋カードごとの周辺情報)が初回表示に同時に走っていた。開いたタブだけ取れば
   * 初回は1タブぶんで済み、一度開いたタブは残すので切り替えの体感は変わらない
   * (スクロール位置・読み込んだページも保たれる)。
   */
  const [mountedTabs, setMountedTabs] = useState<ReadonlySet<RecordsTab>>(
    () => new Set([startTab]),
  );
  // 「すべて」タブが空か（null=未判定）。全種別を含むため、これが空＝記録が1件も無い。
  // サーバで取った「すべて」タブの条件なしの1ページ目が空なら、最初から空として描く
  // (マウント後の判定を待つと、記録の無い人にも絞り込みバーが一瞬出て消え、レイアウトがずれる)
  // 別のタブから始めるときは使わない。「すべて」の一覧をマウントしないので、使い回された描画の
  // 後に記録を作っていても、空の判定を直すものがいない
  const [allEmpty, setAllEmpty] = useState<boolean | null>(() =>
    startTab === "all" &&
    initialTab === "all" &&
    recordListFilterKey(initialFilter) === "" &&
    initial != null &&
    initial.records.length === 0 &&
    !initial.has_next
      ? true
      : null,
  );

  // 「すべて」タブの空判定を受け取る（全記録を含むため記録ゼロの検出に使える）。
  const handleAllEmptyChange = useCallback((isEmpty: boolean) => {
    setAllEmpty(isEmpty);
  }, []);

  // 記録が1つも無いときはフローティング（トップへ戻る／＋作成）を隠す。
  // 作成は空状態カード内の「記録を作成する」ボタンから行える。
  const hideFloating = allEmpty === true;

  // タブごとのスクロール位置を保存
  const scrollPositions = useRef<Record<RecordsTab, number>>({
    all: 0,
    official: 0,
    tonamel: 0,
    unofficial: 0,
  });

  /*
   * 絞り込みの条件。全タブに共通(タブを切り替えても条件は保つ)。
   * 条件は URL のクエリに持つ(useRecordListFilterInUrl)。詳細から戻ったときやリロードしたときに、
   * サーバ描画の時点から同じ条件の一覧になる。サーバで取った1ページ目は条件が一致するときだけ使うので、
   * URL の条件と食い違えば取り直しになる。
   * 条件を変えたら、一覧の先頭から見せる
   */
  const { filter, filterKey, applyFilter, clearFilter } = useRecordListFilterInUrl({
    initialFilter,
    onApplied: scrollToTop,
  });
  const initialFilterKey = recordListFilterKey(initialFilter);

  /*
   * バーに出す件数(表示中のタブの、いまの条件に当たる記録の件数)。各一覧が通知した件数をタブごとに覚える。
   * サーバで取った1ページ目があれば、そのタブの件数は最初から分かる
   */
  const {
    total: shownTotal,
    isTotalStale,
    onTotalCountChange: handleTotalCountChange,
  } = useRecordListTotals({
    tab: selectedKey,
    filterKey,
    initial:
      startTab === initialTab && filterKey === initialFilterKey
        ? { tab: initialTab, total: initial?.total_count }
        : undefined,
  });

  /*
   * 条件が変わると一覧は先頭から取り直しになる。ほかのタブは選ばれたときに取るので、
   * マウントは表示中のタブだけに戻す(見ていないタブの取り直しを走らせない)。
   * シートを閉じ終えるのを待つ間にタブが切り替わっていても、いま選んでいるタブを残す。
   * 描画中に合わせるので、古いマウントのまま新しい条件の一覧が一瞬作られることはない
   */
  const [mountedFilterKey, setMountedFilterKey] = useState(filterKey);
  if (mountedFilterKey !== filterKey) {
    setMountedFilterKey(filterKey);
    setMountedTabs(new Set([selectedKey]));
  }

  // 条件が変わると一覧は先頭から取り直しになるので、覚えていたタブごとのスクロール位置は捨てる
  useEffect(() => {
    for (const tab of RECORDS_TABS) scrollPositions.current[tab] = 0;
  }, [filterKey]);

  const handleSelectionChange = (key: React.Key) => {
    const tab = key as RecordsTab;

    // 切り替え前のスクロール位置を保存
    scrollPositions.current[selectedKey] = window.scrollY;

    // リロード後もサーバ描画の時点から同じタブで描けるように保存する
    writeRecordsSelectedTab(tab);

    setSelectedKey(tab);
    setMountedTabs((prev) => (prev.has(tab) ? prev : new Set(prev).add(tab)));
  };

  // 「すべて」のタブへ切り替える(絞り込んで0件のタブに出す案内から)
  const handleShowAllTab = () => handleSelectionChange("all");

  // スクロール位置を当てたタブ。初回マウントでは当てないための前回値
  const restoredKeyRef = useRef<RecordsTab>(selectedKey);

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
      {!hideFloating && (
        <>
          <ScrollUpFloating />
          <CreateRecordFloating eventType={selectedKey} />
        </>
      )}
      <div className="pt-12 w-full">
        <Tabs
          fullWidth
          size="md"
          selectedKey={selectedKey}
          onSelectionChange={handleSelectionChange}
          className={`fixed z-50 ${TOP_CHROME} ${RECORDS_TAB_BAR_POSITION} pl-1 pr-1`}
          classNames={{
            cursor: "",
            tab: `h-8 ${TAB_PILL_UNTIL_MEASURED}`,
            tabList: "",
            tabContent: "font-bold",
          }}
        >
          {RECORDS_TABS.map((tab) => (
            <Tab key={tab} title={RECORDS_TAB_TITLES[tab]} />
          ))}
        </Tabs>
      </div>

      {/* 記録が1件も無い人には出さない(絞り込む対象が無い)。条件付きで開いたときは出す */}
      {(allEmpty !== true || filterKey !== "") && (
        <div className={RECORD_LIST_FILTER_BAR_COLUMN}>
          <RecordListFilterBar
            userId={userId}
            filter={filter}
            tab={selectedKey}
            onChange={applyFilter}
            total={shownTotal}
            isTotalStale={isTotalStale}
          />
        </div>
      )}

      {RECORDS_TABS.map((tab) => (
        <div
          key={tab}
          className="w-full pt-2 lg:pb-6 lg:max-w-4xl lg:mx-auto"
          hidden={selectedKey !== tab}
        >
          {mountedTabs.has(tab) && (
            <Records
              // 条件が変わったら作り直す(読み込んだページ・カーソルを持ち越さない)
              key={filterKey}
              event_type={tab}
              isActive={selectedKey === tab}
              // サーバで取った1ページ目は、そのタブ・その条件の一覧にだけ渡す
              initialPage={
                tab === initialTab && filterKey === initialFilterKey ? (initial ?? undefined) : undefined
              }
              filter={filter}
              onClearFilter={clearFilter}
              remembersShape
              onEmptyChange={tab === "all" ? handleAllEmptyChange : undefined}
              onTotalCountChange={handleTotalCountChange}
              // 種別のタブで絞り込んで0件でも、「すべて」に当たる記録があれば、そちらへ移るボタンを出す
              onShowAllTab={tab === "all" ? undefined : handleShowAllTab}
            />
          )}
        </div>
      ))}

      {/* 表示中のパネル以外は hidden(display:none)で高さを持たないため、
          クリアランスは4パネルの後に1つ置けば表示中パネル末尾に付く。
          記録が少ないタブ(Tonamel / 自由形式など)でも、末尾がフローティングボタンに
          掛かるときは不足分だけ余白が入る（掛からなければ余白は出ない）。 */}
      <FloatingButtonClearance />
    </>
  );
}
