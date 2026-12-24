"use client";


import { useState, useCallback, useEffect } from "react";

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
import { DeckViewToggleSkeleton } from "@app/components/organisms/Deck/Skeleton/DeckCardSkeleton";

import { useScreenLockLoading } from "@app/hooks/useScreenLockLoading";


import DeckSegmentedControl from "@app/components/molecules/DeckSegmentedControl";
import DeckStatusToggle from "@app/components/molecules/DeckStatusToggle";
import DeckViewToggle from "@app/components/molecules/DeckViewToggle";

import { DecksInitialDataType } from "@app/types/deck";
import { rememberHasArchivedDecks } from "@app/utils/deckListShape";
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
  return { isInitialLoaded: true, isEmpty: !hasItems && !initial.decks.has_next, hasItems };
}

type TabKey = "inuse" | "archived";

type Props = {
  userId: string;
  // サーバで取った初期データ(initialTab のタブの1ページ目・きずな・戦績)。無ければクライアントで取る
  initial?: DecksInitialDataType;
  // サーバが cookie から読んだ選択中タブ。initial.decks はこのタブの一覧
  initialTab?: DecksTab;
};

export default function TemplateDecks({ userId, initial, initialTab }: Props) {
  /*
   * initial がこの描画で取られたものか(戻る操作で使い回された結果なら false)。
   *
   * 使い回しのときだけ、マウント後に一覧・きずな・戦績を取り直す。以前は毎回取り直していたが、
   * 通常の遷移では取り直す必要がないうえ、同時に飛ぶ3本がサーバ側で順番待ちを作っていた
   * (本番ログの実測で、3本のうち最後に始まったものが最も遅い組が 35 組中 24 組)。
   */
  const isInitialFresh = useIsFreshServerRender(initial?.renderId);
  const [refreshKey, setRefreshKey] = useState(0);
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
  const [loadState, setLoadState] = useState<DeckListLoadState>(() => initialLoadState(initial));
  // 利用中タブが空か（null=未判定）。デッキが1つも無い新規ユーザーの検出に使う。
  const [inUseEmpty, setInUseEmpty] = useState<boolean | null>(() =>
    serverTab === "inuse" && loadState.isInitialLoaded ? loadState.isEmpty : null,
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

  const handleCreatedDeck = useCallback(() => {
    setInitialDecks(undefined);
    setIsServerAggregateUsable(false);
    setRefreshKey((prev) => prev + 1);
    setUserTab("inuse");
  }, []);

  const handleSelectionChange = (key: React.Key) => {
    setInitialDecks(undefined);
    setUserTab(key as TabKey);
  };

  // 一覧の読み込み状態を受け取る。空判定は利用中タブのときだけ使う
  // （アーカイブ済みの空はタブ表示に使わない）。
  const handleLoadStateChange = useCallback(
    (state: DeckListLoadState) => {
      setLoadState(state);
      if (selectedKey !== "inuse") return;
      setInUseEmpty(state.isEmpty);
      // 次に空になったときに確認し直す(アーカイブで有無が変わっているため)
      if (!state.isEmpty) setHasArchivedDecks(null);
    },
    [selectedKey],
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
  const showHeader = !loadState.isInitialLoaded || loadState.hasItems || !hideTabs;
  const header = !showHeader ? undefined : !loadState.isInitialLoaded ? (
    <DeckViewToggleSkeleton />
  ) : (
    <div className="grid w-full grid-cols-2 items-center gap-1.5">
      {/* 左右を同じ幅(2列グリッド)にし、状態切替と表示切替を同じ大きさで揃える
          (文字の大きさ・余白・折り返し禁止は SegmentedButtons が持つ) */}
      <div className="min-w-0">
        {!hideTabs && <DeckStatusToggle value={selectedKey} onChange={handleSelectionChange} />}
      </div>
      {/* 表示切替は「空だと確定した」ときだけ隠す。1件以上あるときに限ると、取得に失敗して
          0件のまま再読み込みを待っている間も消えてしまい、ヘッダーの右半分が欠ける */}
      {!loadState.isEmpty && <DeckViewToggle />}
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

      {/* デッキが1つも無いときはフローティング（トップへ戻る／＋登録）も隠す。
          登録は空状態カード内の「デッキを登録する」ボタンから行える。 */}
      {!hideTabs && (
        <>
          <ScrollUpFloating />
          <CreateDeckFloating onCreated={handleCreatedDeck} />
        </>
      )}
      <div className="pt-12 w-full">
        {/* 「自分のデッキ｜みんなの公開デッキ」はデッキの有無によらず常に最上部に出す */}
        <DeckSegmentedControl selected="mine" isLoggedIn />

        {/* 最下部のカードがフローティングボタン（＋/トップへ戻る）と重ならないよう余白を確保するが、
            末尾がボタンに掛からないときは余白を出さず、空白へスクロールできてしまうのを防ぐ
            （FloatingButtonClearance が不足分だけ余白を出し分ける）。
            デッキが1つも無いときはフローティング自体を隠す(上記)ので余白も出さない。
            出すと案内カードの直下に最大200pxの空白が付き、そこへスクロールできてしまう。 */}
        <div className="pt-2 lg:pb-6 lg:max-w-4xl lg:mx-auto">
          <Decks
            key={`${selectedKey}-${refreshKey}`}
            userId={userId}
            isArchived={selectedKey === "archived"}
            initialDecks={selectedKey === serverTab ? initialDecks : undefined}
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
