import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Tabs, Tab } from "@heroui/react";
import { ModalContent, ModalHeader, ModalBody } from "@heroui/react";

import { Modal } from "@app/components/atoms/AppModal";
import Records from "@app/components/organisms/Record/Records";
import RecordListFilterBar from "@app/components/organisms/Record/Filter/RecordListFilterBar";

import { DeckGetByIdResponseType } from "@app/types/deck";

import { useFittedTabList } from "@app/hooks/useFittedTabList";
import { useModalDragToClose } from "@app/hooks/useModalDragToClose";
import { useModalEntered } from "@app/hooks/useModalEntered";
import { useRecordListTotals } from "@app/hooks/useRecordListTotals";
import { closingPassthroughClassNames } from "@app/utils/modal";
import { isZeroDate } from "@app/utils/date";
import { REOPEN_MODAL_RECORD_ID } from "@app/utils/recordModalReopen";
import {
  EMPTY_RECORD_LIST_FILTER,
  RecordListFilter,
  parseRecordListFilter,
  recordListFilterKey,
} from "@app/utils/recordListFilter";

type TabKey = "all" | "official" | "tonamel" | "unofficial";

const TAB_KEYS: TabKey[] = ["all", "official", "tonamel", "unofficial"];

// 本文の上端で、タブ(本文の上に浮いている)と絞り込みのバーに隠れる高さ(px)。
// 貼り付けた枠の pt-12(48) + バーの場所 h-9(36) に、カードとの間の 8px を足したもの。
// 再開時に対象カードを戻す予備の位置に使う(Records の scrollContainerTopInset)
const BODY_TOP_INSET = 92;

// 記録一覧ページと同様に、選択タブを sessionStorage に保存・復元する。
// 詳細ページから戻った際、遷移前に選択していたタブを復元するために使う。
const SELECTED_TAB_STORAGE_KEY = "deckRecordsModalSelectedTab";

// 絞り込みの条件も同じく保存・復元する(記録一覧ページの URL と同じ形の文字列。recordListFilterKey)
const FILTER_STORAGE_KEY = "deckRecordsModalFilter";

// 保存したタブと条件がどのデッキのものか。
// このモーダルは開いたデッキごとに作られて残るので、ほかのデッキのものを戻さないために持つ
const STATE_DECK_STORAGE_KEY = "deckRecordsModalDeckId";

/*
 * 保存したタブと条件を戻すか。詳細から戻って開き直すとき(記録の再開の印がある)で、
 * 保存したのがこのデッキのときだけ戻す。
 *
 * 再開の印だけで決めると、戻った先で記録が見つからず印が残ったまま読み込み直したときなどに、
 * ほかのデッキの記録一覧が、最後に見ていたデッキのタブと条件で開いてしまう(2026-12-13 に再現)。
 * なお「開き直すデッキ」の印(reopenDeckModalDeckId)は使えない。このモーダルはデッキのモーダルを
 * 開いたときに初めて作られ、その時点ではデッキのカードが印を消し終えている。
 */
function shouldRestoreState(deckId: string | undefined): boolean {
  if (typeof window === "undefined" || !deckId) return false;
  return (
    sessionStorage.getItem(REOPEN_MODAL_RECORD_ID) !== null &&
    sessionStorage.getItem(STATE_DECK_STORAGE_KEY) === deckId
  );
}

function resolveRestoredFilter(): RecordListFilter {
  const saved = typeof window !== "undefined" ? sessionStorage.getItem(FILTER_STORAGE_KEY) : null;
  if (!saved) return EMPTY_RECORD_LIST_FILTER;
  const params = new URLSearchParams(saved);
  return parseRecordListFilter((key) => params.get(key));
}

function resolveRestoredTab(): TabKey {
  const savedTab =
    typeof window !== "undefined"
      ? sessionStorage.getItem(SELECTED_TAB_STORAGE_KEY)
      : null;
  if (savedTab === "official" || savedTab === "tonamel" || savedTab === "unofficial") {
    return savedTab;
  }
  return "all";
}

type Props = {
  deck: DeckGetByIdResponseType | null;
  isOpen: boolean;
  onOpenChange: () => void;
  onClose: () => void;
};

export default function DisplayRecordsModal({
  deck,
  isOpen,
  onOpenChange,
  onClose,
}: Props) {
  const attachHeader = useModalDragToClose(onClose);
  // タブの列は、収まっている間だけスクロールの箱でなくす(はみ出す幅の端末では横に送れるようにする)
  const { tabListRef, tabListFitClass } = useFittedTabList();
  // 既定は "すべて"。詳細ページからの戻り（再開）時のみ、遷移前のタブを復元する（このデッキのものだけ）。
  // 通常のオープンでは常に "すべて" から始まる。
  // lazy 初期化で復元することで、保存用エフェクトとの競合を避ける。
  const [selectedKey, setSelectedKey] = useState<TabKey>(() =>
    shouldRestoreState(deck?.id) ? resolveRestoredTab() : "all",
  );
  /*
   * 一度でも選んだタブ。選んだタブの一覧(Records)だけをマウントし、以後は hidden で残す。
   *
   * 以前は着地(parentReady)後に4タブぶんを全部マウントしていた。一覧 API はカードの周辺情報を
   * サーバ側でまとめて取るようになった(recordListServer)ため、1タブのマウントが上流への
   * 20〜30本の取得を伴う。見ていないタブまで開くと、それが4倍になる。
   * 開いたタブだけ取れば1タブぶんで済み、一度開いたタブは残すので切り替えの体感は変わらない。
   */
  const [mountedTabs, setMountedTabs] = useState<ReadonlySet<TabKey>>(
    () => new Set<TabKey>([selectedKey]),
  );
  const bodyRef = useRef<HTMLDivElement | null>(null);
  // いま選んでいるタブ。シートを閉じ終えてから呼ばれる条件の反映が、呼ばれた時点のタブを見るために持つ
  const selectedKeyRef = useRef<TabKey>(selectedKey);
  useEffect(() => {
    selectedKeyRef.current = selectedKey;
  }, [selectedKey]);

  /*
   * 絞り込みの条件(記録一覧ページと同じ。デッキはこのデッキに決まっているので使用デッキの条件は無い)。
   * 全タブに共通。記録一覧ページと違って URL には書かず、このモーダルの中だけで持つ(閉じると外す)。
   * 詳細から戻ってモーダルを開き直すとき(再開)だけ、タブと同じく遷移前の条件を復元する。
   */
  const [filter, setFilter] = useState<RecordListFilter>(() =>
    shouldRestoreState(deck?.id) ? resolveRestoredFilter() : EMPTY_RECORD_LIST_FILTER,
  );
  const filterKey = recordListFilterKey(filter);
  // バーに出す件数(表示中のタブの、いまの条件に当たる記録の件数。一覧が通知する)。
  // 別のデッキで開き直したら、前のデッキの件数は出さない(ownerKey)
  const { total, isTotalStale, onTotalCountChange } = useRecordListTotals({
    tab: selectedKey,
    filterKey,
    ownerKey: deck?.id ?? "",
  });

  /*
   * このデッキに記録があるか(null は未判定)。無ければ絞り込みのバーを出さない(絞り込む対象が無い)。
   * 一覧が読み込み終えた結果で決める(Records の onHasRecordsChange。読み込み中は何も知らせてこない)。
   * どのタブでも1件あれば「ある」。「すべて」タブに無ければ「無い」。ほかのタブに無いだけでは決めない。
   * 判定がつくまでは出さない(記録の無いデッキで、バーが一瞬出て消えないように)。バーの場所は最初から
   * 空けてあるので、出ても一覧は動かない。条件付きで開き直したときは、条件を外せるよう判定を待たずに出す。
   */
  const [hasRecords, setHasRecords] = useState<boolean | null>(null);
  const hasRecordsHandlers = useMemo(
    () =>
      Object.fromEntries(
        TAB_KEYS.map((tab) => [
          tab,
          (has: boolean) => {
            if (has) setHasRecords(true);
            else if (tab === "all") setHasRecords(false);
          },
        ]),
      ) as Record<TabKey, (has: boolean) => void>,
    [],
  );

  /*
   * 現在の選択タブと条件を、どのデッキのものかと一緒に保存しておき、次回の再開時に復元できるようにする。
   * 既定の "すべて"・条件なし(空文字)のままでも保存されるため、戻り時に誤って前のタブ・条件へ復元されない。
   *
   * 保存するのは開いている間だけ。保存先はデッキごとのモーダルで共有しているので、閉じているモーダルまで
   * (マウント時に)書くと、開いているモーダルの保存を上書きしてしまう。
   */
  const deckId = deck?.id;
  useEffect(() => {
    if (!isOpen || !deckId) return;
    sessionStorage.setItem(SELECTED_TAB_STORAGE_KEY, selectedKey);
    sessionStorage.setItem(FILTER_STORAGE_KEY, filterKey);
    sessionStorage.setItem(STATE_DECK_STORAGE_KEY, deckId);
  }, [isOpen, deckId, selectedKey, filterKey]);

  // モーダルを閉じたとき（開→閉の遷移時）に既定の "すべて" へ戻す。
  // DisplayRecordsModal は閉じても再マウントされず state が残るため、
  // これがないと再開で復元したタブが次回の通常オープンにも引き継がれてしまう。
  // 初期マウント時の isOpen=false で誤ってリセットしないよう、前回値で遷移のみ検知する。
  const prevIsOpenRef = useRef(isOpen);
  useEffect(() => {
    if (prevIsOpenRef.current && !isOpen) {
      setSelectedKey("all");
      // 次に開いたときは「すべて」から始まるので、マウント済みの記憶もそこへ戻す
      // (残したままだと閉じている間も4タブぶんの一覧を抱え続ける)
      setMountedTabs(new Set<TabKey>(["all"]));
      // 絞り込みも外す(次に開いたときは条件なしから)
      setFilter(EMPTY_RECORD_LIST_FILTER);
      setHasRecords(null);
      // 保存も消す(閉じている間は保存し直さないので、ここで消しておく)
      sessionStorage.removeItem(SELECTED_TAB_STORAGE_KEY);
      sessionStorage.removeItem(FILTER_STORAGE_KEY);
      sessionStorage.removeItem(STATE_DECK_STORAGE_KEY);
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  // タブごとのスクロール位置を保存
  const scrollPositions = useRef<Record<TabKey, number>>({
    all: 0,
    official: 0,
    tonamel: 0,
    unofficial: 0,
  });

  /*
   * 条件を変える。一覧は先頭から取り直しになるので、表示中のタブだけをマウントし直し
   * (見ていないタブの取り直しを走らせない)、スクロール位置も先頭へ戻す。
   */
  const applyFilter = useCallback(
    (next: RecordListFilter) => {
      if (recordListFilterKey(next) === filterKey) return;
      setFilter(next);
      setMountedTabs(new Set<TabKey>([selectedKeyRef.current]));
      for (const tab of TAB_KEYS) scrollPositions.current[tab] = 0;
      bodyRef.current?.scrollTo({ top: 0, behavior: "auto" });
    },
    [filterKey],
  );
  const clearFilter = useCallback(() => applyFilter(EMPTY_RECORD_LIST_FILTER), [applyFilter]);

  const handleSelectionChange = (key: React.Key) => {
    // 切り替え前のスクロール位置を保存
    if (bodyRef.current) {
      scrollPositions.current[selectedKey] = bodyRef.current.scrollTop;
    }

    const tab = key as TabKey;
    setSelectedKey(tab);
    setMountedTabs((prev) => (prev.has(tab) ? prev : new Set(prev).add(tab)));
  };

  // タブ切り替え後にスクロール復元
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTo({
        top: scrollPositions.current[selectedKey],
        behavior: "auto",
      });
    }
  }, [selectedKey]);

  // このモーダルが開いている間だけ「デッキの記録一覧モーダル内にいる」ことを記録する。
  // 記録カードから詳細ページへ遷移した際、DisplayRecordModal がこの値を読み取り、
  // 戻り遷移でデッキモーダル＋記録一覧モーダルを再開するための deck.id を保存する。
  useEffect(() => {
    if (isOpen && deck) {
      sessionStorage.setItem("activeDeckRecordsModalDeckId", deck.id);
      // アーカイブ済みデッキかどうかも記録する（archived_at がゼロ値=未アーカイブ）。
      // 戻り時にデッキページのタブ（利用中/アーカイブ済み）を切り替えるために使う。
      const archived = !isZeroDate(deck.archived_at);
      sessionStorage.setItem("activeDeckRecordsModalArchived", archived ? "1" : "0");
    } else {
      sessionStorage.removeItem("activeDeckRecordsModalDeckId");
      sessionStorage.removeItem("activeDeckRecordsModalArchived");
    }

    return () => {
      sessionStorage.removeItem("activeDeckRecordsModalDeckId");
      sessionStorage.removeItem("activeDeckRecordsModalArchived");
    };
  }, [isOpen, deck]);

  // このモーダルの開閉アニメーション完了を表すフラグ。
  // 再開時に記録カードのモーダルを開く際、このモーダルがまだアニメーション中だと
  // HeroUI（react-aria）のフォーカス管理と競合して記録カードのモーダルが
  // 表示されないため、アニメーション完了後（parentReady=true）まで待ってから開く。
  // あわせて、着地までは Records にスケルトンを出させ、カード一覧の実体化
  // (大きなコミット)が入場アニメーション中に走ってシートが引っかかるのを防ぐ。
  const parentReady = useModalEntered(isOpen);

  return (
    <Modal
      isOpen={isOpen}
      size="md"
      placement="bottom"
      hideCloseButton
      isDismissable={false}
      onOpenChange={onOpenChange}
      onClose={() => {}}
      className="h-[calc(100dvh-104px)] max-h-[calc(100dvh-104px)] mt-26 my-0 rounded-b-none"
      classNames={{
        base: "sm:max-w-full lg:max-w-2xl",
        ...closingPassthroughClassNames(isOpen),
      }}
    >
      <ModalContent>
        {() => (
          <>
            {/* スワイプ検知 */}
            <ModalHeader
              ref={attachHeader}
              className="relative px-3 py-3 pb-0 flex flex-col gap-1.5 cursor-grab touch-none"
            >
              {/* スワイプバー */}
              <div className="mx-auto h-1 w-32 mb-1.5 rounded-full bg-default-300" />

              <div>記録一覧</div>

              <div className="pt-0">
                <Tabs
                  fullWidth
                  size="md"
                  selectedKey={selectedKey}
                  onSelectionChange={handleSelectionChange}
                  // タブはヘッダーの通常フローから浮かせ、ModalBody 側の pt-12 で
                  // その分の余白を確保している。基準は fixed(ビューポート)ではなく
                  // absolute(relative なヘッダー = モーダル幅)にすること。
                  // fixed だと画面幅いっぱいに広がるため、モーダルが画面より狭くなる
                  // タブレット以上(base の sm:mx-6 / lg:max-w-2xl)ではみ出していた
                  className="absolute z-50 left-0 right-0"
                  ref={tabListRef}
                  classNames={{
                    cursor: "",
                    tab: "h-8",
                    // 収まっている間は HeroUI 既定の overflow-x-scroll を打ち消す。溢れていないのに
                    // overflow を持つ要素は、iOS でその上から始まるスワイプが
                    // usePreventScroll(react-aria) に殺されるため(他モーダルのTabsと同じ対策)。
                    // 幅 360px 以下では4つのタブが収まらないので、そのときは横に送れるようにする(useFittedTabList)
                    tabList: tabListFitClass,
                    tabContent: "font-bold",
                  }}
                >
                  <Tab key="all" title="すべて" />
                  <Tab key="official" title="公式イベント" />
                  <Tab key="tonamel" title="Tonamel" />
                  <Tab key="unofficial" title="自由形式" />
                </Tabs>
              </div>
            </ModalHeader>
            {/*
              本文は縦にだけ送る。iOS では、指を斜め・横に動かすと絞り込みのバーと一覧が左右にずれて
              跳ね返っていた(横にはみ出す中身は無い)。モーダルを開いている間、react-aria の usePreventScroll が
              全要素に overscroll-behavior: contain を付け、WebKit はそれを「親へスクロールを渡さない」に
              変えるため、横にも auto になっているこの箱(overflow-y-auto だけだと overflow-x も auto)が
              横の動きを自分で受け取って跳ね返る。
                - overscroll-x-none: この箱の横の跳ね返りを切る(WebKit は none の向きだけ bounces を切る)
                - touch-pan-y: 横の指の動きをスクロールに使わない。touch-action は途中のスクロールの箱で
                  初期値に戻るので、記録カードの本体(HeroUI の CardBody は overflow-y-auto)にも付けてある
                  (RecordCardBase)。タグ・チップの列(横スクロール)は自分の箱で初期値に戻るので、
                  これまでどおり横に送れる
            */}
            <ModalBody
              ref={bodyRef}
              className="px-2 py-2 flex flex-col overflow-y-auto overscroll-x-none touch-pan-y [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] scrollbar-none"
            >
              {/*
                絞り込みのバー。本文のスクロールに対して上端(タブの下)に貼り付ける(sticky)。
                タブは本文の上に浮いている(absolute)ので、その高さぶんの余白(pt-12)ごと貼り付け、
                不透明な地色で下を流れるカードを隠す。
                バーの場所(h-9。ボタン 28px + 下の 8px)は、バーを出さないときも空けておく。記録があるかは一覧を読み込むまで
                分からず、分かってから場所を作ると一覧が上下に動くため
              */}
              <div className="sticky -top-2 z-40 -mx-2 -mt-2 bg-content1 px-3 pt-12">
                <div className="h-9">
                  {deck && (hasRecords === true || filterKey !== "") && (
                    <RecordListFilterBar
                      userId={deck.user_id}
                      filter={filter}
                      tab={selectedKey}
                      onChange={applyFilter}
                      placement="inline"
                      deckId={deck.id}
                      total={total}
                      isTotalStale={isTotalStale}
                    />
                  )}
                </div>
              </div>

              {/* 表示中のタブだけをマウントする(mountedTabs)。4タブ分を一度にマウントすると、
                  そのコミットの重さで入場アニメーションが引っかかり、一覧 API も4本走る。
                  着地(parentReady)までは holdSkeleton で実体化を待たせ、入場を妨げない。 */}
              {TAB_KEYS.map((tab) => (
                <div key={tab} hidden={selectedKey !== tab} className="pt-2">
                  {mountedTabs.has(tab) && (
                    <Records
                      // 条件が変わったら作り直す(読み込んだページ・カーソルを持ち越さない)
                      key={filterKey}
                      event_type={tab}
                      deck_id={deck ? deck.id : ""}
                      isActive={selectedKey === tab}
                      parentReady={parentReady}
                      holdSkeleton={!parentReady}
                      nestedInModal
                      scrollContainerRef={bodyRef}
                      scrollContainerTopInset={BODY_TOP_INSET}
                      filter={filter}
                      onClearFilter={clearFilter}
                      onHasRecordsChange={hasRecordsHandlers[tab]}
                      onTotalCountChange={onTotalCountChange}
                      onShowAllTab={tab === "all" ? undefined : () => handleSelectionChange("all")}
                    />
                  )}
                </div>
              ))}
            </ModalBody>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
