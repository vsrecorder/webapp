"use client";


import { useState, useCallback, useEffect } from "react";

import { useDisclosure } from "@heroui/react";

import { useClientValue } from "@app/hooks/useClientValue";
import { useReturnTargetItem } from "@app/hooks/useReturnTargetItem";
import {
  REOPEN_DECK_MODAL_ARCHIVED,
  REOPEN_DECK_MODAL_DECK_ID,
} from "@app/utils/deckModalReopen";
import { writeSessionStorage } from "@app/utils/sessionStorageStore";

import ScreenLockLoading from "@app/components/atoms/ScreenLockLoading";
import ScrollUpFloating from "@app/components/atoms/Floating/ScrollUpFloating";
import FloatingButtonClearance from "@app/components/atoms/Floating/FloatingButtonClearance";
import CreateDeckFloating from "@app/components/molecules/Floating/CreateDeckFloating";

import Decks, { DeckListLoadState } from "@app/components/organisms/Deck/Decks";
import DeckListFilterBar from "@app/components/organisms/Deck/Filter/DeckListFilterBar";
import DeckListFilterSheet from "@app/components/organisms/Deck/Filter/DeckListFilterSheet";
import DeckListSortSheet from "@app/components/organisms/Deck/Filter/DeckListSortSheet";
import { DECK_LIST_HEADER_STACK } from "@app/components/organisms/Deck/Filter/deckListFilterBarLayout";
import { DeckViewToggleSkeleton } from "@app/components/organisms/Deck/Skeleton/DeckCardSkeleton";

import { useDeckListFilterInUrl } from "@app/hooks/useDeckListFilterInUrl";
import { useScreenLockLoading } from "@app/hooks/useScreenLockLoading";

import DeckStatusToggle from "@app/components/molecules/DeckStatusToggle";
import DeckViewToggle from "@app/components/molecules/DeckViewToggle";

import { DecksInitialDataType } from "@app/types/deck";
import { DeckListFilter, EMPTY_DECK_LIST_FILTER, deckListFilterKey } from "@app/utils/deckListFilter";
import { DeckListSort, readDeckListSort, writeDeckListSort } from "@app/utils/deckListSort";
import { rememberHasArchivedDecks } from "@app/utils/deckListShape";
import { navigateAfterModalClose } from "@app/utils/modalHistory";
import { useIsFreshServerRender } from "@app/utils/serverRenderFreshness";
import {
  DecksTab,
  readDecksInitialTab,
  writeDecksSelectedTab,
} from "@app/utils/decksSelectedTab";

const INITIAL_LOAD_STATE: DeckListLoadState = { isInitialLoaded: false, isEmpty: false, hasItems: false };

// サーバで取った1ページ目から、最初の描画の時点の読み込み状態を決める(Decks の判定と同じ規則)
function initialLoadState(initial: DecksInitialDataType | undefined): DeckListLoadState {
  if (!initial?.decks || !initial.kizuna) return INITIAL_LOAD_STATE;

  const hasItems = initial.decks.decks.length > 0;
  return {
    isInitialLoaded: true,
    isEmpty: !hasItems && !initial.decks.has_next,
    hasItems,
    totalCount: initial.decks.total_count ?? null,
  };
}

// 条件を変えたあと、一覧の先頭へ戻す
const scrollToTop = () => window.scrollTo({ top: 0, behavior: "auto" });

type TabKey = "inuse" | "archived";

type Props = {
  userId: string;
  // サーバで取った初期データ(initialTab のタブの1ページ目・きずな・戦績)。無ければクライアントで取る
  initial?: DecksInitialDataType;
  // サーバが cookie から読んだ選択中タブ。initial.decks はこのタブの一覧
  initialTab?: DecksTab;
  // URL のクエリから読んだ絞り込みの条件。initial.decks はこの条件での一覧
  initialFilter?: DeckListFilter;
  // サーバが cookie から読んだ並び順。initial.decks はこの並びでの一覧
  initialSort?: DeckListSort;
};

export default function TemplateDecks({
  userId,
  initial,
  initialTab,
  initialFilter = EMPTY_DECK_LIST_FILTER,
  initialSort = "",
}: Props) {
  /*
   * initial がこの描画で取られたものか(戻る操作で使い回された結果なら false)。
   *
   * 使い回しのときだけ、マウント後に一覧・きずな・戦績を取り直す。以前は毎回取り直していたが、
   * 通常の遷移では取り直す必要がないうえ、同時に飛ぶ3本がサーバ側で順番待ちを作っていた
   * (本番ログの実測で、3本のうち最後に始まったものが最も遅い組が 35 組中 24 組)。
   */
  const isInitialFresh = useIsFreshServerRender(initial?.renderId);
  const [refreshKey, setRefreshKey] = useState(0);
  /*
   * 絞り込みの条件。利用中・アーカイブ済みの両方に共通(切り替えても条件は保つ)。
   * 条件は URL のクエリに持つ(useDeckListFilterInUrl。記録一覧と同じ)。詳細から戻ったときや
   * リロードしたときに、サーバ描画の時点から同じ条件の一覧になる。
   * 条件を変えたら、一覧の先頭から見せる
   */
  const { filter, filterKey, applyFilter, clearFilter } = useDeckListFilterInUrl({
    initialFilter,
    onApplied: scrollToTop,
  });
  const initialFilterKey = deckListFilterKey(initialFilter);
  const isFiltered = filterKey !== "";
  // 絞り込みのシートの開閉。シートは一覧(Decks)の外に置く(理由は DeckListFilterBar のコメント)
  const {
    isOpen: isFilterSheetOpen,
    onOpen: openFilterSheet,
    onOpenChange: onFilterSheetOpenChange,
    onClose: closeFilterSheet,
  } = useDisclosure();
  // 並び順のシートの開閉。絞り込みのシートと同じく、一覧(Decks)の外に置く
  const {
    isOpen: isSortSheetOpen,
    onOpen: openSortSheet,
    onOpenChange: onSortSheetOpenChange,
    onClose: closeSortSheet,
  } = useDisclosure();
  /*
   * 並び順(登録が新しい順・最近使った順・対戦数が多い順)。cookie に覚える(deckListPrefs)。
   * 利用者が変える(userSort)までは、ブラウザで cookie を読み直した値。サーバ描画とハイドレーションでは
   * サーバが読んだ値(initialSort)。アプリの中の移動で使い回されたサーバ描画は、並びを変える前のものかも
   * しれないので、cookie を読み直す(タブと同じ)。サーバで取った1ページ目は、並びが同じときだけ使う(下)
   */
  const serverSort: DeckListSort = initialSort;
  const clientInitialSort = useClientValue(readDeckListSort, serverSort);
  const [userSort, setUserSort] = useState<DeckListSort | null>(null);
  const sort: DeckListSort = userSort ?? clientInitialSort;
  // サーバ描画と同じタブから始める(cookie に無ければ利用中)。マウント後に再開フラグを見て決め直す
  const serverTab: DecksTab = initialTab ?? "inuse";
  /*
   * サーバで取ったデッキの1ページ目(serverTab のタブ)。最初に表示する Decks にだけ渡す。
   *
   * タブの切り替えや登録で Decks が作り直されるときは渡さない。作り直す時点では
   * アーカイブや削除で一覧が変わっている可能性があり、ページを開いた時点の値を
   * 出し直すと消したはずのデッキが戻ってしまう。
   */
  const [initialDecks, setInitialDecks] = useState(initial?.decks ?? undefined);
  /*
   * サーバで取ったきずな・戦績を Decks に渡してよいか。タブの切り替えでは変わらないので渡し続けるが、
   * 登録したら渡さない。新しいデッキが入っていない値で、渡すと Decks は(いま取られた値として)
   * 取り直しをやめ、SWR のキャッシュまでその値で上書きするため、新しいデッキのきずなLv.が出なくなる。
   */
  const [isServerAggregateUsable, setIsServerAggregateUsable] = useState(true);
  /*
   * 選択中のタブ。利用者が切り替える(userTab)までは、ブラウザで決め直した初期タブ:
   * 遷移再開フラグ(reopenDeckModalArchived)が立っていればそちらを優先し、なければ cookie に
   * 保存済みのタブ(通常はサーバ描画と同じ)。骨格(DeckListPageSkeleton)と同じ規則で決める
   * (食い違うと骨格→実体でカードの高さが変わる)。サーバ描画とハイドレーションでは serverTab。
   */
  const [userTab, setUserTab] = useState<TabKey | null>(null);
  const clientInitialTab = useClientValue(readDecksInitialTab, serverTab);
  const selectedKey: TabKey = userTab ?? clientInitialTab;
  // 表示中の一覧(Decks)の読み込み状態。ヘッダー(状態切替・表示切替)の出し分けに使う。
  // サーバで取れていれば最初から分かる。通知を待つと、0件の人にも一瞬バーの骨格が出て下が動く
  // サーバで取った1ページ目は、その条件の一覧にだけ使う。URL の条件と食い違えば(戻る操作で
  // 古い描画が使い回されたとき)一覧は取り直しになるので、読み込み前から始める
  const [loadState, setLoadState] = useState<DeckListLoadState>(() =>
    filterKey === initialFilterKey ? initialLoadState(initial) : INITIAL_LOAD_STATE,
  );
  /*
   * 一覧の上に出す件数。最後に分かった件数を持ち続け、条件・タブ・並びを変えて読み込み直している間は
   * 前の件数を残す(loadState.totalCount が null の間。長引けば薄くなる)。読み込みのあいだ消すと、右に並ぶチップが
   * 件数の幅だけ動く。件数を返さない古い上流では null のままで、何も出ない
   */
  const [lastTotal, setLastTotal] = useState<number | null>(loadState.totalCount ?? null);
  // 利用中タブが空か（null=未判定）。デッキが1つも無い新規ユーザーの検出に使う。
  // 絞り込み中の0件は「利用中のデッキが無い」ことを意味しないので、判定に使わない
  const [inUseEmpty, setInUseEmpty] = useState<boolean | null>(() =>
    serverTab === "inuse" && !isFiltered && loadState.isInitialLoaded ? loadState.isEmpty : null,
  );
  // アーカイブ済みにデッキがあるか（null=未確認）。利用中が空のときだけ確認する。
  // サーバが確かめていればその値から始める(戻る操作で使い回された値は古いかもしれないので使わない)
  const [hasArchivedDecks, setHasArchivedDecks] = useState<boolean | null>(
    isInitialFresh ? (initial?.hasArchived ?? null) : null,
  );
  /*
   * 戻り遷移でデッキモーダルを再開する対象デッキが、アーカイブ済みタブ側か
   * （null=再開対象なし）。対象タブの Decks にだけ自動追加読み込みを担わせる。
   * sessionStorage のフラグを「外部ストア」として描画中に読む(useSessionStorageItem)。
   * 対象デッキのフラグは DeckCard が再開したときに消え、アーカイブ側かのフラグは
   * 再開の一連の処理が終わったとき(handleReopenSettled)に消す
   */
  // 表示中に書かれたフラグ(デッキモーダルから別ページへ進む直前)は受け取らない(useReturnTargetItem)
  const reopenDeckId = useReturnTargetItem(REOPEN_DECK_MODAL_DECK_ID);
  const reopenArchivedFlag = useReturnTargetItem(REOPEN_DECK_MODAL_ARCHIVED);
  const reopenTargetArchived =
    reopenDeckId !== null && reopenArchivedFlag !== null ? reopenArchivedFlag === "1" : null;
  /*
   * 戻り遷移でのデッキモーダル再開が済むまで、画面全体をローディングで覆う。
   *
   * 再開時は「タブの切り替え → 対象デッキが出るまでの自動追加読み込み →
   * 対象デッキへの自動スクロール」が続けて走る。素のままだと一覧が伸びていく様子と
   * 勝手なスクロールが見えてしまい、その途中で触ると位置もずれるため、
   * 一連の処理が終わるまで覆って操作も受け付けないようにする。
   */
  const {
    isLocked: isReopening,
    lock: lockScreen,
    release: releaseScreen,
  } = useScreenLockLoading();

  // 再開対象があれば、探し始める時点から画面を覆う
  useEffect(() => {
    if (reopenTargetArchived !== null) lockScreen();
  }, [reopenTargetArchived, lockScreen]);

  // 再開対象のデッキが無いのにアーカイブ側かのフラグだけが残っていれば、役目を終えているので捨てる
  useEffect(() => {
    if (reopenDeckId === null && reopenArchivedFlag !== null) {
      writeSessionStorage(REOPEN_DECK_MODAL_ARCHIVED, null);
    }
  }, [reopenDeckId, reopenArchivedFlag]);

  // 選択タブを cookie に保存し、リロード後はサーバ描画の時点から同じタブで描けるようにする。
  useEffect(() => {
    writeDecksSelectedTab(selectedKey);
  }, [selectedKey]);

  /*
   * 条件が変わると一覧(Decks)は作り直しになり、先頭から取り直す。
   *   - サーバで取った1ページ目はもう渡さない(あとで同じ条件に戻しても、その間にアーカイブや削除で
   *     一覧が変わっている可能性がある。タブの切り替えと同じ扱い)
   *   - 読み込み状態は読み込み前に戻す(前の条件の「0件」や「1件以上」を、新しい一覧が通知するまで
   *     持ち越さない)
   * 描画中に合わせるので、前の条件の状態のまま新しい一覧が一瞬描かれることはない
   */
  const [mountedFilterKey, setMountedFilterKey] = useState(filterKey);
  // 条件(または並び順)をこの画面で一度でも変えたか。変えられたのはヘッダー(絞り込みバー)が出ていたからで、
  // 以後は読み込みを待たずにヘッダーの中身を出す(下の header)
  const [hasFilterChanged, setHasFilterChanged] = useState(false);
  if (mountedFilterKey !== filterKey) {
    setMountedFilterKey(filterKey);
    setHasFilterChanged(true);
    setInitialDecks(undefined);
    setLoadState(INITIAL_LOAD_STATE);
  }

  const handleCreatedDeck = useCallback(() => {
    setInitialDecks(undefined);
    setIsServerAggregateUsable(false);
    setRefreshKey((prev) => prev + 1);
    setUserTab("inuse");
    // 登録したデッキが条件に合わないと一覧に出てこないので、条件は外す。
    // この時点では登録のモーダルがまだ開いている。開いたまま URL を書き換えると、モーダルが
    // 「戻る」で閉じるために積んだ履歴の目印が消えるので、閉じ終えてから書く(絞り込みのシートと同じ)
    if (isFiltered) navigateAfterModalClose(clearFilter);
  }, [isFiltered, clearFilter]);

  const handleSelectionChange = (key: React.Key) => {
    setInitialDecks(undefined);
    setUserTab(key as TabKey);
  };

  /*
   * 並び順を変える。cookie に覚え(次に開いたときも同じ並びで、サーバ描画の時点からその並びになる)、
   * 一覧を作り直して先頭から見せる(Decks の key に並びを入れてある。カーソルの形が並びごとに違う)。
   * サーバで取った1ページ目はもう渡さない(あとで同じ並びに戻しても、その間にアーカイブや削除で一覧が
   * 変わっている可能性がある。タブの切り替えと同じ扱い)
   */
  const handleSortChange = useCallback((next: DeckListSort) => {
    writeDeckListSort(next);
    setUserSort(next);
    setInitialDecks(undefined);
    // 並びを変えるたびに切替が骨格へ戻ると、押したボタンの真横でヘッダーがちらつく(絞り込みと同じ)
    setHasFilterChanged(true);
    scrollToTop();
  }, []);

  // 一覧の読み込み状態を受け取る。空判定は利用中タブのときだけ使う
  // （アーカイブ済みの空はタブ表示に使わない）。
  const handleLoadStateChange = useCallback(
    (state: DeckListLoadState) => {
      setLoadState(state);
      if (state.totalCount != null) setLastTotal(state.totalCount);
      // 絞り込み中の0件は「利用中のデッキが無い」ことを意味しない(タブを隠す判定に使わない)
      if (selectedKey !== "inuse" || isFiltered) return;
      setInUseEmpty(state.isEmpty);
      // 次に空になったときに確認し直す(アーカイブで有無が変わっているため)
      if (!state.isEmpty) setHasArchivedDecks(null);
    },
    [selectedKey, isFiltered],
  );

  // 再開処理（自動追加読み込み→自動スクロール）が終わったら覆いを外す。
  // 対象デッキへスクロールした直後にデッキモーダルが開くため、すぐ外すと
  // モーダルが開き切る前の一覧が一瞬見えてしまう。開閉アニメーション（約300ms）が
  // 終わるまで覆いを残し、覆いが消えたときにはモーダルが出ている状態にする。
  // 役目を終えたアーカイブ側かのフラグもここで捨てる（DeckCard が使う reopenDeckModalDeckId は残す）
  const handleReopenSettled = useCallback(() => {
    writeSessionStorage(REOPEN_DECK_MODAL_ARCHIVED, null);
    releaseScreen(350);
  }, [releaseScreen]);

  // 利用中が空になったときだけ、アーカイブ済みデッキの有無を一度確認する。
  // これで「デッキが1つも無い（新規ユーザー）」と「利用中は空だがアーカイブ済みはある」を区別する。
  // 利用中に1件でもあれば確認しない(確認結果も handleLoadStateChange で捨てる)。
  useEffect(() => {
    if (inUseEmpty !== true || hasArchivedDecks !== null) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/decks?archived=true&cursor=`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!res.ok) {
          // 判定できないときはタブを残す側に倒し、アーカイブ済みへ辿れなくなるのを防ぐ。
          if (!cancelled) setHasArchivedDecks(true);
          return;
        }
        const data = await res.json();
        if (!cancelled) setHasArchivedDecks(Array.isArray(data?.decks) && data.decks.length > 0);
      } catch {
        if (!cancelled) setHasArchivedDecks(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [inUseEmpty, hasArchivedDecks]);

  // 次に開くときの骨格のために、アーカイブ済みの有無を覚える
  useEffect(() => {
    if (inUseEmpty === true && hasArchivedDecks !== null) {
      rememberHasArchivedDecks(hasArchivedDecks);
    }
  }, [inUseEmpty, hasArchivedDecks]);

  // デッキが1つも無い（新規ユーザー）ときはタブを隠す。判定中は隠す側に倒し、
  // アーカイブ済みにデッキがあると分かった場合のみタブを残す（common caseのちらつき回避）。
  const hideTabs = inUseEmpty === true && hasArchivedDecks !== true;

  // 一覧ヘッダー(左: 利用中／アーカイブ済み、右: リスト／ギャラリー)。
  //   - 初回ロード中はスケルトン
  //   - 1件以上あるか、状態切替を出す(デッキが1つでもある)ならヘッダーを出す
  //     (一覧が空でも、空の利用中からアーカイブ済みへ移れるようにする)
  //   - デッキが1つも無い新規ユーザーには出さない
  //   - 2段目は絞り込みのバー(記録一覧と同じ。ヘッダーを出すときは常に出す)。右端に並び順のボタン
  const showHeader = !loadState.isInitialLoaded || loadState.hasItems || !hideTabs;
  // 絞り込み中と、この画面で条件を変えたあとは、読み込みを待たずに切替を出す。条件を変えるたびに
  // 切替が骨格へ戻ると、バーを操作した指の真上でヘッダーがちらつく。絞り込み中は0件でも切替を
  // 出すので(下)、読み込みの結果でヘッダーの形が変わることもない
  const showsToggleSkeleton = !loadState.isInitialLoaded && !isFiltered && !hasFilterChanged;
  const header = !showHeader ? undefined : (
    <div className={DECK_LIST_HEADER_STACK}>
      {showsToggleSkeleton ? (
        <DeckViewToggleSkeleton />
      ) : (
        <div className="grid w-full grid-cols-2 items-center gap-1.5">
          {/* 左右を同じ幅(2列グリッド)にし、状態切替と表示切替を同じ大きさで揃える
              (文字の大きさ・余白・折り返し禁止は SegmentedButtons が持つ) */}
          <div className="min-w-0">
            {!hideTabs && <DeckStatusToggle value={selectedKey} onChange={handleSelectionChange} size="lg" />}
          </div>
          {/* 表示切替は「空だと確定した」ときだけ隠す。1件以上あるときに限ると、取得に失敗して
              0件のまま再読み込みを待っている間も消えてしまい、ヘッダーの右半分が欠ける。
              絞り込みで0件のときは隠さない(条件を変えれば出てくるので、切替の出し入れでヘッダーを揺らさない) */}
          {(isFiltered || !loadState.isEmpty) && <DeckViewToggle />}
        </div>
      )}
      <DeckListFilterBar
        userId={userId}
        filter={filter}
        onChange={applyFilter}
        onOpen={openFilterSheet}
        total={lastTotal}
        isTotalStale={loadState.totalCount == null}
        sort={sort}
        onOpenSort={openSortSheet}
      />
    </div>
  );

  // 空状態のページは1画面に収め、余白へのスクロールを止める。
  // ただし背の低い端末で案内カードが1画面に収まらないときは止めない
  // (止めると下の「デッキを登録する」ボタンに届かなくなる)。
  // 収まるかはフォントや画像の到着で後から変わるので、リサイズだけでなく
  // 文書の高さの変化(ResizeObserver)にも追従して判定し直す。
  useEffect(() => {
    if (!hideTabs) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;

    const apply = () => {
      const fits = html.scrollHeight <= window.innerHeight + 1;
      html.style.overflow = fits ? "hidden" : prevHtml;
      body.style.overflow = fits ? "hidden" : prevBody;
    };
    apply();
    window.addEventListener("resize", apply);
    const observer = new ResizeObserver(apply);
    observer.observe(body);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, [hideTabs]);

  return (
    <>
      {/* 再開中の目隠し。デッキモーダルより前面に出したいので、
          この位置（ページ最前面のポータル）で描画する。 */}
      {isReopening && <ScreenLockLoading label="デッキ情報を開いています" />}

      {/* 絞り込みのシート。「絞り込み」のボタンはヘッダー(一覧の中)にあるが、シートは一覧の外に置く */}
      <DeckListFilterSheet
        isOpen={isFilterSheetOpen}
        onOpenChange={onFilterSheetOpenChange}
        onClose={closeFilterSheet}
        userId={userId}
        filter={filter}
        onApply={applyFilter}
      />

      {/* 並び順のシート。ボタンはヘッダー(一覧の中)にあるが、シートは一覧の外に置く(絞り込みのシートと同じ理由) */}
      <DeckListSortSheet
        isOpen={isSortSheetOpen}
        onOpenChange={onSortSheetOpenChange}
        onClose={closeSortSheet}
        sort={sort}
        onChange={handleSortChange}
      />

      {/* デッキが1つも無いときはフローティング（トップへ戻る／＋登録）も隠す。
          登録は空状態カード内の「デッキを登録する」ボタンから行える。 */}
      {!hideTabs && (
        <>
          <ScrollUpFloating />
          <CreateDeckFloating onCreated={handleCreatedDeck} />
        </>
      )}
      {/* 上の余白(pt-2)は、すぐ下の pt-2 と合わせて DeckViewToggleBar の空き枠の既定値(-mt-4)の
          前提になっている。変えるときはそちらも合わせること */}
      <div className="pt-2 w-full">
        {/* 最下部のカードがフローティングボタン（＋/トップへ戻る）と重ならないよう余白を確保するが、
            末尾がボタンに掛からないときは余白を出さず、空白へスクロールできてしまうのを防ぐ
            （FloatingButtonClearance が不足分だけ余白を出し分ける）。
            デッキが1つも無いときはフローティング自体を隠す(上記)ので余白も出さない。
            出すと案内カードの直下に最大200pxの空白が付き、そこへスクロールできてしまう。 */}
        <div className="pt-2 lg:pb-6 lg:max-w-4xl lg:mx-auto">
          <Decks
            // 条件・並びが変わったら作り直す(読み込んだページ・カーソルを持ち越さない)
            key={`${selectedKey}-${refreshKey}-${filterKey}-${sort}`}
            userId={userId}
            isArchived={selectedKey === "archived"}
            // サーバで取った1ページ目は、そのタブ・その条件・その並びの一覧にだけ渡す
            initialDecks={
              selectedKey === serverTab && filterKey === initialFilterKey && sort === serverSort
                ? initialDecks
                : undefined
            }
            filterQuery={filterKey}
            onClearFilter={clearFilter}
            sort={sort}
            // 絞り込んで0件のとき、もう片方に条件に合うデッキがあれば、そちらへ切り替えるボタンを出す。
            // 状態切替を出していないとき(デッキが1つも無い人)は渡さない
            onSwitchStatus={
              hideTabs ? undefined : () => handleSelectionChange(selectedKey === "inuse" ? "archived" : "inuse")
            }
            initialKizuna={isServerAggregateUsable ? initial?.kizuna : undefined}
            initialUsage={isServerAggregateUsable ? initial?.usage : undefined}
            isInitialFresh={isInitialFresh}
            onCreated={handleCreatedDeck}
            onLoadStateChange={handleLoadStateChange}
            header={header}
            isReopenTargetTab={
              reopenTargetArchived !== null &&
              reopenTargetArchived === (selectedKey === "archived")
            }
            onReopenSettled={handleReopenSettled}
          />
          {!hideTabs && <FloatingButtonClearance />}
        </div>
      </div>
    </>
  );
}
