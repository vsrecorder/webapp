"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useSearchParams } from "next/navigation";

import { Tabs, Tab } from "@heroui/react";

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
import { RECORDS_TABS, RecordsTab } from "@app/utils/recordListPrefs";
import { writeRecordsSelectedTab } from "@app/utils/recordsSelectedTab";
import { TOP_CHROME } from "@app/utils/headerBar";
import {
  EMPTY_RECORD_LIST_FILTER,
  RECORD_LIST_FILTER_KEYS,
  RecordListFilter,
  parseRecordListFilter,
  recordListFilterKey,
  recordListFilterToSearchParams,
} from "@app/utils/recordListFilter";

const TAB_TITLES: Record<RecordsTab, string> = {
  all: "すべて",
  official: "公式イベント",
  tonamel: "Tonamel",
  unofficial: "自由形式",
};

type Props = {
  // サーバで取った initialTab のタブの1ページ目。無ければクライアントで取る
  initial?: RecordGetResponseType | null;
  // サーバが cookie から読んだ選択中タブ(recordListPrefs)。initial はこのタブの一覧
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
  // サーバ描画と同じタブから始める(cookie に無ければ「すべて」)。
  // 以前は sessionStorage からマウント後に復元していたので、別のタブを選んでいた人には
  // 「すべて」の一覧が一瞬出てから切り替わって見えていた
  const [selectedKey, setSelectedKey] = useState<RecordsTab>(initialTab);
  // いま選んでいるタブ。あとから呼ばれる処理(シートを閉じ終えてからの条件の反映)が、
  // 作られた時点のタブではなく、呼ばれた時点のタブを見るために持つ
  const selectedKeyRef = useRef<RecordsTab>(initialTab);
  /*
   * 一度でも選んだタブ。選んだタブの一覧(Records)だけをマウントし、以後は hidden で残す。
   *
   * 以前は4タブぶんを最初から全部マウントしていたので、見ていないタブの取得
   * (一覧＋カードごとの周辺情報)が初回表示に同時に走っていた。開いたタブだけ取れば
   * 初回は1タブぶんで済み、一度開いたタブは残すので切り替えの体感は変わらない
   * (スクロール位置・読み込んだページも保たれる)。
   */
  const [mountedTabs, setMountedTabs] = useState<ReadonlySet<RecordsTab>>(
    () => new Set([initialTab]),
  );
  // 「すべて」タブが空か（null=未判定）。全種別を含むため、これが空＝記録が1件も無い。
  // サーバで取った「すべて」タブの条件なしの1ページ目が空なら、最初から空として描く
  // (マウント後の判定を待つと、記録の無い人にも絞り込みバーが一瞬出て消え、レイアウトがずれる)
  const [allEmpty, setAllEmpty] = useState<boolean | null>(() =>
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
   *
   * 条件は URL のクエリにも書く。詳細から戻ったときやリロードしたときに、サーバ描画の
   * 時点から同じ条件の一覧になる。履歴は積まない(replaceState)。戻るで条件を1つずつ
   * 遡るより、一覧に入る前の画面へ戻れるほうが期待に合うため。
   */
  /*
   * 初期値は props(サーバが読んだ条件)ではなく、いまの URL から読む。
   * 条件を変えたあと詳細へ進んで「戻る」と、Next は最初に描いたときの内容(古い initialFilter)を
   * 使い回すことがあり、URL は新しい条件なのに一覧は古い条件で描かれていた(手元で確認)。
   * サーバで取った1ページ目は条件が一致するときだけ使うので、食い違えば取り直しになる。
   * useSearchParams はサーバ描画でもリクエストの URL を返すので、ハイドレーションでずれない。
   */
  const searchParams = useSearchParams();
  const urlFilter = useMemo(
    () => (searchParams ? parseRecordListFilter((key) => searchParams.get(key)) : null),
    [searchParams],
  );
  const urlFilterKey = urlFilter ? recordListFilterKey(urlFilter) : null;
  const [filter, setFilter] = useState<RecordListFilter>(() => urlFilter ?? initialFilter);
  const filterKey = recordListFilterKey(filter);
  const initialFilterKey = recordListFilterKey(initialFilter);

  /*
   * この画面に居るまま URL の条件だけが変わったら、一覧の条件を URL に合わせ直す。
   *
   * 絞り込み中に下部ナビの「記録一覧」を押す(/records へ進む)、適用のあとに「進む」で
   * シートを開いたときの履歴へ入る、などで起きる。Next はクエリだけの違いではこの部品を
   * 作り直さないので、合わせないと URL は条件なしなのにチップと一覧は絞り込んだまま残り、
   * リロードや詳細からの「戻る」で条件が変わって見える。
   *
   * 自分で書き換えたとき(applyFilter)は、URL が追いついた時点で一覧の条件と同じなので何もしない。
   */
  const [syncedUrlFilterKey, setSyncedUrlFilterKey] = useState(urlFilterKey);
  if (urlFilterKey !== syncedUrlFilterKey) {
    setSyncedUrlFilterKey(urlFilterKey);
    if (urlFilter && urlFilterKey !== filterKey) {
      setFilter(urlFilter);
      setMountedTabs(new Set([selectedKey]));
    }
  }

  // 条件が変わると一覧は先頭から取り直しになるので、覚えていたタブごとのスクロール位置は捨てる
  useEffect(() => {
    for (const tab of RECORDS_TABS) scrollPositions.current[tab] = 0;
  }, [filterKey]);

  // この画面が出ているか。シートを閉じ終えるのを待つ間に画面が外れたら、条件を反映しない
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const applyFilter = useCallback(
    (next: RecordListFilter) => {
      // 待ちの間にほかのページへ移っていたら、そのページの URL に条件を書いてしまう
      if (!mountedRef.current) return;
      if (recordListFilterKey(next) === filterKey) return;

      const url = new URL(window.location.href);
      for (const key of RECORD_LIST_FILTER_KEYS) url.searchParams.delete(key);
      for (const [key, value] of recordListFilterToSearchParams(next)) {
        url.searchParams.set(key, value);
      }
      // state は null で渡す。window.history.state(Next の __NA 付き)を渡すと Next は自分の
      // 書き込みとみなして router の URL を更新せず、次に router の状態が変わったときに
      // 元の URL へ書き戻してしまう(手元で確認)。null なら Next が内部の状態を写したうえで URL を取り込む
      window.history.replaceState(null, "", url.toString());

      setFilter(next);
      // 条件が変わると一覧は先頭から取り直しになる。ほかのタブは選ばれたときに取るので、
      // マウントは表示中のタブだけに戻す(見ていないタブの取り直しを走らせない)。
      // 待ちの間にタブが切り替わっていても、いま選んでいるタブを残す
      setMountedTabs(new Set([selectedKeyRef.current]));
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [filterKey],
  );

  const clearFilter = useCallback(() => applyFilter(EMPTY_RECORD_LIST_FILTER), [applyFilter]);

  const handleSelectionChange = (key: React.Key) => {
    const tab = key as RecordsTab;

    // 切り替え前のスクロール位置を保存
    scrollPositions.current[selectedKey] = window.scrollY;

    // リロード後もサーバ描画の時点から同じタブで描けるように保存する
    writeRecordsSelectedTab(tab);

    selectedKeyRef.current = tab;
    setSelectedKey(tab);
    setMountedTabs((prev) => (prev.has(tab) ? prev : new Set(prev).add(tab)));
  };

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
            tab: "h-8",
            tabList: "",
            tabContent: "font-bold",
          }}
        >
          {RECORDS_TABS.map((tab) => (
            <Tab key={tab} title={TAB_TITLES[tab]} />
          ))}
        </Tabs>
      </div>

      {/* 記録が1件も無い人には出さない(絞り込む対象が無い)。条件付きで開いたときは出す */}
      {(allEmpty !== true || filterKey !== "") && (
        <div className={RECORD_LIST_FILTER_BAR_COLUMN}>
          <RecordListFilterBar userId={userId} filter={filter} tab={selectedKey} onChange={applyFilter} />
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
              onEmptyChange={tab === "all" ? handleAllEmptyChange : undefined}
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
