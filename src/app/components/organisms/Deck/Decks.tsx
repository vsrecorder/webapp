"use client";

import { useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";

import { Spinner } from "@heroui/spinner";
import { Button, useDisclosure } from "@heroui/react";
import { addToast } from "@heroui/react";

import DeckCard from "@app/components/organisms/Deck/DeckCard";
import {
  DeckListEmptyArchived,
  DeckListEmptyInUse,
} from "@app/components/organisms/Deck/DeckListEmpty";
import { DeckCardSkeletons } from "@app/components/organisms/Deck/Skeleton/DeckCardSkeleton";
import DeckViewToggleBar from "@app/components/organisms/Deck/DeckViewToggleBar";
import FetchError from "@app/components/molecules/FetchError";
import { useDeckListShape } from "@app/hooks/useDeckListShape";
import { useDeckListView } from "@app/hooks/useDeckListView";

import { LuArrowLeftRight, LuCirclePlus, LuSearchX } from "react-icons/lu";

import {
  DeckType,
  DeckData,
  DeckGetResponseType,
  isFavoritedDeck,
} from "@app/types/deck";
import { DeckUsageStatType } from "@app/types/deck_usage_stat";
import { KizunaType } from "@app/types/kizuna";
import { useDeckUsageAllTime } from "@app/hooks/useDeckUsageStats";
import { useKizunaDecksState } from "@app/hooks/useKizunaLevels";
import { stepDeckPage } from "@app/utils/deckListPage";
import { DeckListSort } from "@app/utils/deckListPrefs";
import { rememberDeckList } from "@app/utils/deckListShape";
import { createLazyModal } from "@app/utils/lazyModal";

// デッキ登録モーダルはスプライト選択・タグ選択を抱えて重いので、開くまで読まない
// (理由と仕組みは createLazyModal を参照。デッキ詳細モーダルと同じ扱い)
const CreateDeckModal = createLazyModal(
  () => import("@app/components/organisms/Deck/Modal/CreateDeckModal"),
);
import {
  scrollToDeckCard,
  REOPEN_DECK_MODAL_DECK_ID,
  REOPEN_DECK_MODAL_WITH_RECORDS,
} from "@app/utils/deckModalReopen";
import { ZERO_DATE } from "@app/utils/date";
import { refreshPrefetchedPages } from "@app/utils/routerCacheClient";
import { forgetDeckOptions } from "@app/utils/deckOptionsClient";
import { writeSessionStorage } from "@app/utils/sessionStorageStore";
import { useReturnTargetItem } from "@app/hooks/useReturnTargetItem";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";

// APIが「未設定」を表すために返す日時のゼロ値(Goのtime.Timeのゼロ値)。
// お気に入りの解除を再取得を待たずに画面へ反映するとき、この値を入れる。

// filterQuery は絞り込みの条件(deckListFilterKey の形。BFF はページの URL と同じキーで受ける)。
// sort は並び順(既定の「登録が新しい順」なら付けない)
async function fetchDecks(isArchived: boolean, cursor: string, filterQuery: string, sort: DeckListSort = "") {
  // カーソルは base64。並びを指定したときは + や / を含むことがあり、そのまま URL に置くと + が空白に化ける
  const params = new URLSearchParams({ archived: String(isArchived), cursor });
  for (const [key, value] of new URLSearchParams(filterQuery)) params.append(key, value);
  if (sort) params.set("sort", sort);

  const res = await fetch(`/api/decks?${params}`, {
    cache: "no-store",
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  const ret: DeckGetResponseType = await res.json();

  // 想定外の形（decksが配列でない）で返ってきた場合も「取得失敗」として扱う
  if (!Array.isArray(ret?.decks)) {
    throw new Error("Unexpected decks response");
  }

  return ret;
}

// 一覧の読み込み状態。親(TemplateDecks)がヘッダー(状態切替・表示切替)の出し分けと、
// デッキが1つも無い新規ユーザーの判定に使う。
export type DeckListLoadState = {
  // 初回の読み込みが終わったか(終わるまでヘッダーはスケルトン)
  isInitialLoaded: boolean;
  // 初回ロードが終わり、追加読み込みも無く、1件も無い
  isEmpty: boolean;
  // 1件以上表示している
  hasItems: boolean;
  // 条件(利用中かどうか・絞り込み)に当たるデッキの件数。まだ分からない・上流が返さないなら null。
  // 一覧の上の件数表示に使う
  totalCount?: number | null;
};

type Props = {
  userId: string;
  isArchived: boolean;
  // サーバで取った1ページ目(BFF /api/decks と同じ形)。渡されたときは初回の取得を省き、
  // 最初の描画からカードを出す(サーバ描画の HTML にもカードが載る)
  initialDecks?: DeckGetResponseType;
  // サーバで取ったきずな・戦績。無ければクライアントで取る
  initialKizuna?: KizunaType | null;
  initialUsage?: DeckUsageStatType | null;
  // 上の初期データがこの描画で取られたものか(戻る操作で使い回された結果なら false)。
  // 使い回しのときだけ、マウント後に取り直して最新へ差し替える
  isInitialFresh?: boolean;
  onCreated?: () => void;
  // 読み込み状態が変わるたびに親へ通知する(マウント直後にも一度呼ぶ)。
  onLoadStateChange?: (state: DeckListLoadState) => void;
  // 戻り遷移でデッキモーダルを再開する対象タブか。
  // 対象デッキが2ページ目以降にいると「更に読み込む」まで DeckCard が
  // マウントされず再開できないため、このタブでだけ自動で追加読み込みする。
  // 対象タブ以外が担うと、見つからないまま再開フラグを捨ててしまうので親が判定する。
  isReopenTargetTab?: boolean;
  // 再開の一連の処理（自動追加読み込み→対象デッキへの自動スクロール）が
  // 終わったことを親へ一度だけ通知する。見つからなかった場合・取得に失敗した場合も
  // 「これ以上は待たない」ことを伝えるために呼ぶ（親はこれで画面の覆いを外す）。
  onReopenSettled?: () => void;
  // 一覧ヘッダー(状態切替・表示切替)の中身。undefined ならヘッダーの行ごと出さない。
  // 何を出すか(スケルトン・切替・非表示)は親が読み込み状態(onLoadStateChange)から決める。
  header?: React.ReactNode;
  // 絞り込みの条件(deckListFilterKey の形 = ページの URL のクエリ)。空文字なら絞り込まない。
  // 条件が変わったら、親が key で作り直すこと(読み込んだページ・カーソルを持ち越さない)
  filterQuery?: string;
  // 絞り込んで1件も無いときの「条件をクリア」
  onClearFilter?: () => void;
  // 並び順(deckListPrefs)。変わったら、親が key で作り直すこと(カーソルの形が並びごとに違う)
  sort?: DeckListSort;
  // 絞り込んで1件も無いが、もう片方(利用中 ⇔ アーカイブ済み)には条件に合うデッキがあるときに出す
  // 「アーカイブ済みを見る」「利用中を見る」。渡されなければ案内ごと出さない
  onSwitchStatus?: () => void;
};

export default function Decks({
  userId,
  isArchived,
  initialDecks,
  initialKizuna,
  initialUsage,
  isInitialFresh = false,
  onCreated,
  onLoadStateChange,
  isReopenTargetTab = false,
  onReopenSettled,
  header,
  filterQuery = "",
  onClearFilter,
  sort = "",
  onSwitchStatus,
}: Props) {
  const isFiltered = filterQuery !== "";
  // サーバで取った1ページ目を、クライアントで取った場合と同じ手順(stepDeckPage)で初期状態にする
  const [initialStep] = useState(() =>
    initialDecks ? stepDeckPage(initialDecks, new Set(), "") : null,
  );
  const [items, setItems] = useState<DeckType[]>(() => initialStep?.appended ?? []);
  // デッキごとの全期間の戦績(対戦記録が無いデッキは含まれない)。
  // SWR で持ち、タブ切替や戻り遷移で Decks が作り直されても取り直しを待たずに出す
  const {
    stats: deckUsageStats,
    isLoading: usageLoading,
    failed: usageFailed,
    isRetrying: usageRetrying,
    retry: retryUsage,
  } = useDeckUsageAllTime(userId, initialUsage, isInitialFresh);
  const [nextCursor, setNextCursor] = useState<string>(
    () => initialStep?.nextCursor ?? "",
  );
  const [hasMore, setHasMore] = useState(() => initialStep?.hasNext ?? true);
  // 条件に当たるデッキの件数(上流が先頭のページでだけ返す total_count)。分からなければ null。
  // この画面で削除・アーカイブ・アーカイブの解除をしたら、そのぶん減らす(handleRemove)
  const [totalCount, setTotalCount] = useState<number | null>(() => initialDecks?.total_count ?? null);
  const [isInitialLoaded, setIsInitialLoaded] = useState(initialStep !== null);
  /*
   * サーバで取った1ページ目を裏で取り直している間。
   *
   * ブラウザの「戻る」ではサーバ描画の結果(RSC)がそのまま再利用され、ページは再描画されない
   * (実測で確認)。記録を付けたりデッキ詳細でアーカイブしたりして戻ると initialDecks は古い。
   * そこで**使い回しのときだけ**(isInitialFresh が false)、マウント直後に1ページ目を
   * 取り直して差し替える。いま取られたものなら取り直さない(通常の遷移では通信が増えないうえ、
   * 同時に飛ぶ他の要求とサーバ側で順番待ちを作らない)。
   * 取り直しの間は骨格を出さず(カードは既に出ている)、追加読み込みだけ待たせる
   * (差し替えと2ページ目の追記が交錯しないように)。
   */
  const [isRefreshing, setIsRefreshing] = useState(
    initialStep !== null && !isInitialFresh,
  );
  /*
   * 上の取り直しで一覧を差し替えた回数。DeckCard へ渡し、増えたときだけカードの手元の状態
   * (デッキ・表示中のバージョン)を取り直した内容で入れ直させる。
   *
   * カードは自分のモーダルで行った変更(新バージョンの作成など)を自分の state にだけ持ち、
   * 一覧(items)には返さない。そのため「渡されるデータが変わったら入れ直す」にすると、
   * お気に入りの切り替え(items を作り直す)のたびに、作ったばかりのバージョンが古いものへ戻る。
   * サーバから取り直したとき、つまりこの回数が増えたときだけ入れ直す。
   */
  const [refreshCount, setRefreshCount] = useState(0);
  // デッキ一覧の取得に失敗したか。失敗した位置（初回か追加読み込みか）に関わらず、
  // 一覧の末尾にエラーと再読み込みボタンを出す。
  const [error, setError] = useState(false);
  // 「更に読み込む」(または失敗後の再読み込み)を押して、続きを待っている間
  const [manualLoadPending, setManualLoadPending] = useState(false);
  // 表示モードは localStorage に保存された値を購読する。
  const view = useDeckListView();
  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  // deck_id → きずなの算出結果。灯の濃さ・揺れ方・きずなLv.の表示に使う。
  // 取得が終わるまで(kizunaLoading)はカードを出さず骨格のままにする。デッキだけ先に出すと、
  // きずな行(リスト29px/ギャラリー34px)が後から足されて一覧全体が伸びる二段ジャンプになる。
  // デッキ一覧ときずなは並行して取り、応答時間もほぼ同じ(本番 p50 でともに 30ms 台)なので、
  // 待つことで遅れる時間はごくわずか
  const {
    decks: kizunaDecks,
    isLoading: kizunaInitialLoading,
    isValidating: kizunaValidating,
  } = useKizunaDecksState(userId, initialKizuna, isInitialFresh);
  // カードを一度でも出したか。出した後は骨格へ戻さない(下の待ち合わせは最初の表示だけに効かせる)
  const [hasShownCards, setHasShownCards] = useState(false);
  // 手元のきずな(キャッシュ)に無いデッキが一覧にあり、取り直している最中か。
  // 登録直後は新しいデッキが古いキャッシュに無く、そのまま出すときずな行が無いカードになり、
  // 取り直しが届いた時点で行が足されて一覧が伸びる。最初の表示はこれも待つ
  const kizunaMissing =
    kizunaValidating && items.some((item) => !kizunaDecks.has(item.data.id));
  const kizunaLoading = kizunaInitialLoading || (!hasShownCards && kizunaMissing);

  // 削除・アーカイブ・アーカイブの解除のあとに、カードを一覧から外す
  const handleRemove = (id: string) => {
    setItems((prev) => prev.filter((d) => d.data.id !== id));
    // このタブの条件に当たるデッキが1つ減る(カードは1回しか外せないので、押した回数ぶん減らしてよい)
    setTotalCount((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    // 利用中のデッキが変わると、ホームの相棒デッキも変わる
    refreshPrefetchedPages();
    // 記録の作成の使用デッキの選択肢からも外す・戻す
    forgetDeckOptions();
  };

  /*
   * お気に入りの切り替え。
   *
   * お気に入りはユーザごとに最大1つで、設定すると他のデッキは解除される。
   * その解除は個々のカードからは反映できないため、API呼び出しも一覧全体への
   * 反映もここでまとめて行う（カードは★の表示とタップの通知だけを担う）。
   */
  const [favoritePendingDeckId, setFavoritePendingDeckId] = useState<string | null>(null);

  const handleToggleFavorite = useCallback(async (id: string, next: boolean) => {
    setFavoritePendingDeckId(id);

    try {
      const res = await fetch(`/api/decks/${id}/${next ? "favorite" : "unfavorite"}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!res.ok) {
        throw new Error(await httpErrorMessage(res));
      }

      const updated: DeckData = await res.json();

      // 対象のデッキだけをサーバの返した日時で更新し、他は解除済みとして揃える。
      // 「1つだけ」の状態を画面側でも守るため、解除の反映は対象以外にも及ぶ。
      setItems((prev) =>
        prev.map((d) => ({
          ...d,
          data: {
            ...d.data,
            favorited_at:
              d.data.id === id ? updated.favorited_at : (ZERO_DATE as unknown as Date),
          },
        })),
      );

      // ホームの相棒デッキはお気に入りのデッキを出す。先読みしたホームを捨てないと、変える前のデッキが残る
      refreshPrefetchedPages();
      // 記録の作成の使用デッキの選択肢は、お気に入りを先頭に出す
      forgetDeckOptions();

      addToast({
        title: next ? "お気に入りに設定しました" : "お気に入りを解除しました",
        description: next
          ? "デッキ一覧と記録作成のデッキ選択で先頭に表示されます"
          : undefined,
        color: "success",
        timeout: 3000,
      });
    } catch (error) {
      console.error(error);

      const errorMessage =
        errorMessageOf(error);

      addToast({
        title: next ? "お気に入りの設定に失敗" : "お気に入りの解除に失敗",
        description: (
          <>
            お気に入りの更新に失敗しました
            <br />
            {errorMessage}
          </>
        ),
        color: "danger",
        timeout: 5000,
      });
    } finally {
      setFavoritePendingDeckId(null);
    }
  }, []);

  /*
   * これまでに取得済みのデッキID。重複表示の抑止と、
   * 「次のページに未取得のデッキがあるか」の判定に使う。
   *
   * 利用中タブの1ページ目だけはお気に入りのデッキが先頭へ繰り上げられるため、
   * そのデッキは本来の位置（＝より後ろのページ）でも再び返ってくる。
   * 先読みしたページを件数だけで判定すると、中身が取得済みのお気に入り1件でも
   * 「まだある」と誤判定し、押しても1件も増えない「更に読み込む」が出てしまう。
   */
  const loadedDeckIdsRef = useRef<Set<string>>(
    new Set(initialStep?.appended.map((d) => d.data.id)),
  );

  /*
   * 戻り遷移で再開する対象デッキ。sessionStorage のフラグを「外部ストア」として描画中に読み
   * (useSessionStorageItem)、対象タブ(isReopenTargetTab)でだけ受け取る。
   * 見つかった後の再開(モーダルを開く・フラグの削除)は DeckCard 側が担い、
   * フラグが消えるとその場で null になる
   */
  // 表示中に書かれたフラグ(デッキモーダルから別ページへ進む直前)は受け取らない(useReturnTargetItem)
  const savedReopenDeckId = useReturnTargetItem(REOPEN_DECK_MODAL_DECK_ID);
  const pendingReopenDeckId = isReopenTargetTab ? savedReopenDeckId : null;
  const reopenTargetFound =
    pendingReopenDeckId !== null &&
    items.some((item) => item.data.id === pendingReopenDeckId);
  // 対象デッキが描画されるまで自動で続きを読む。
  // 取得に失敗した状態で続けると同じ cursor を延々と取り直す（＝覆いも外れない）ため打ち切る。
  // きずな待ちの間はカードが描画されていない(骨格のまま)ので、描画されてから探す
  const autoLoadPending =
    pendingReopenDeckId !== null &&
    !reopenTargetFound &&
    hasMore &&
    !error &&
    !kizunaLoading;

  /*
   * 続きを読み込んでいる最中か。読み込みの「要求」は state ではなく条件から導く:
   * 初回の読み込み・対象デッキを探すための自動読み込み・「更に読み込む」の押下のいずれかで、
   * 読める続きがあり(hasMore)、1ページ目の取り直し中でない間。
   * 下の effect はこれが立っている間、次のページを取って一覧に足す。足し終えると
   * (nextCursor が進むので)条件を見直し、まだ立っていれば次のページを取る
   */
  const isLoading =
    !isRefreshing &&
    hasMore &&
    (!isInitialLoaded || autoLoadPending || manualLoadPending);

  useEffect(() => {
    if (!isLoading) return;

    let cancelled = false;
    (async () => {
      try {
        const loadedDeckIds = loadedDeckIdsRef.current;
        let cursor = nextCursor;
        let hasNext = true;
        let appendedCount = 0;

        /*
         * 1ページ取って、未取得のデッキだけを足す(足す・続きの有無・カーソルの進め方は stepDeckPage)。
         * 「更に読み込む」を出すかは、BFF(/api/decks)が1件多く取って返す has_next で決める。
         * 以前は次のページを先読みして判定していたが、その往復が終わるまで骨格が消えず、
         * 初回表示が1往復ぶん遅れていた。
         *
         * 続けて次のページも読むのは、次のどちらかのときだけ:
         *   - 未取得のデッキが1件も増えなかった(取得済みのお気に入りだけのページだった)
         *   - 次ページの先頭が取得済みのデッキで、続きに未取得があるか読まないと分からない
         * 利用中タブの1ページ目では先頭へ繰り上げられたお気に入りのデッキが、本来の位置
         * (＝より後ろのページ)でも再び返るためこうなる。お気に入りが1件だけの現状では
         * 最終ページでしか起こらないためほぼ回らないが、繰り上げ対象が増えたときに
         * 一覧が途中で黙って止まったり、押しても増えない「更に読み込む」が出たりするのを防ぐ。
         * ページ数は有限で、カーソルが進まないときは打ち切るので必ず終わる。
         */
        for (;;) {
          const page: DeckGetResponseType = await fetchDecks(isArchived, cursor, filterQuery, sort);
          if (cancelled) return;

          // 件数は先頭のページ(カーソルなし)でだけ返る。続きのページでは変わらないので、そのまま使う
          if (page.total_count !== undefined) setTotalCount(page.total_count);

          const step = stepDeckPage(page, loadedDeckIds, cursor);

          step.appended.forEach((d) => loadedDeckIds.add(d.data.id));
          if (step.appended.length > 0) {
            appendedCount += step.appended.length;
            setItems((prev) => [...prev, ...step.appended]);
          }

          hasNext = step.hasNext;
          cursor = step.nextCursor;

          if (!hasNext) break;
          if (appendedCount > 0 && !step.peekLoaded) break;
        }

        setHasMore(hasNext);
        setNextCursor(cursor);
      } catch (err) {
        if (cancelled) return;
        console.error("Error loading items:", err);
        // hasMoreはtrueのまま残す。再読み込みボタンから同じcursorで取り直せるようにするため。
        setError(true);
      } finally {
        if (!cancelled) {
          setIsInitialLoaded(true);
          setManualLoadPending(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoading, isArchived, nextCursor, filterQuery, sort]);

  // 「更に読み込む」と、失敗後の再読み込み。読み込み中・取り直し中・続きが無いときは何もしない
  const loadMore = () => {
    if (isLoading || isRefreshing || !hasMore) return;

    setError(false);
    setManualLoadPending(true);
  };

  // サーバで取った1ページ目の取り直し(理由は isRefreshing のコメント)。
  // 使い回しの初期データを渡されたときだけ、マウント時に一度だけ走る
  useEffect(() => {
    if (initialStep === null || isInitialFresh) return;

    let cancelled = false;
    (async () => {
      try {
        const page = await fetchDecks(isArchived, "", filterQuery, sort);
        if (cancelled) return;

        if (page.total_count !== undefined) setTotalCount(page.total_count);

        const step = stepDeckPage(page, new Set(), "");
        const loadedDeckIds = loadedDeckIdsRef.current;
        loadedDeckIds.clear();
        step.appended.forEach((d) => loadedDeckIds.add(d.data.id));
        setItems(step.appended);
        setRefreshCount((n) => n + 1);
        setNextCursor(step.nextCursor);
        setHasMore(step.hasNext);
      } catch (err) {
        // 取れなくても初期値の一覧は出ているので、そのまま使う
        console.error("Error refreshing decks:", err);
      } finally {
        if (!cancelled) setIsRefreshing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialStep, isInitialFresh, isArchived, filterQuery, sort]);

  // 再開完了の通知は一度だけ。スクロール後も items（きずな・戦績の反映など）は
  // 更新され続けるため、通知済みかを ref で覚えておく。
  const reopenSettledRef = useRef(false);
  const onReopenSettledRef = useRef(onReopenSettled);
  useEffect(() => {
    onReopenSettledRef.current = onReopenSettled;
  }, [onReopenSettled]);

  const settleReopen = useCallback(() => {
    if (reopenSettledRef.current) return;
    reopenSettledRef.current = true;
    onReopenSettledRef.current?.();
  }, []);

  // 再開対象が無い（既に消費済み等）。待つものが無いので親を待たせない。
  useEffect(() => {
    if (isReopenTargetTab && savedReopenDeckId === null) settleReopen();
  }, [isReopenTargetTab, savedReopenDeckId, settleReopen]);

  // 対象デッキが一覧に現れたら、その位置までスクロールする。
  //
  // useLayoutEffect なのは順序のため。DeckCard はマウント時の useEffect(passive)で
  // モーダルを開くが、モーダルが開くと背面がスクロールロックされ、閉じたときに
  // ロック直前の位置へ戻される。レイアウトエフェクトは同じコミットの passive より
  // 必ず先に走るため、ここでロック前の位置を合わせておく。
  // スムーススクロールだとロックが掛かる頃には移動が終わっておらず、途中の位置が
  // 記録されてしまうため、瞬間移動(auto)にする。
  useLayoutEffect(() => {
    if (!pendingReopenDeckId) return;
    // きずな待ちの間はカードが描画されていない(骨格のまま)ので、描画されてから測る
    if (kizunaLoading) return;
    if (!items.some((item) => item.data.id === pendingReopenDeckId)) return;

    scrollToDeckCard(pendingReopenDeckId);

    // 対象デッキが描画されてスクロールも済んだ時点で、再開処理としては終わり。
    // 追加読み込みの完了（次ページの先読み）まで待つと、その間ずっと覆いが残って
    // 開いたばかりのデッキモーダルまで隠してしまうため、ここで通知する。
    settleReopen();
  }, [pendingReopenDeckId, items, kizunaLoading, settleReopen]);

  // 対象デッキが見つからないまま自動読み込みを打ち切ったときも、覆いが残り続けないよう通知する
  useEffect(() => {
    if (pendingReopenDeckId === null || reopenTargetFound) return;
    if (!isInitialLoaded || isLoading || isRefreshing || kizunaLoading) return;

    if (error) {
      // 取得に失敗した。sessionStorage のフラグは残すので、末尾の再読み込みボタンから
      // 取り直して対象デッキが現れれば、DeckCard 側で再開はできる。
      settleReopen();
      return;
    }

    if (!hasMore) {
      // 全件読み込んでも見つからない（削除済み・別タブのデッキ等）。
      // フラグを残すと、後で「更に読み込む」を押した時などに
      // 意図しないタイミングでモーダルが開いてしまうため捨てる。
      writeSessionStorage(REOPEN_DECK_MODAL_DECK_ID, null);
      writeSessionStorage(REOPEN_DECK_MODAL_WITH_RECORDS, null);
      settleReopen();
    }
  }, [
    pendingReopenDeckId,
    reopenTargetFound,
    isInitialLoaded,
    isLoading,
    isRefreshing,
    kizunaLoading,
    hasMore,
    error,
    settleReopen,
  ]);

  // 初回の読み込み(デッキ一覧ときずな)が済み、カードを出せる状態か。
  // 親へ通知する読み込み状態や、空状態・「更に読み込む」の出し分けはこれを基準にする
  const settled = isInitialLoaded && !kizunaLoading;
  if (settled && !hasShownCards) setHasShownCards(true);
  // 初回読み込み中(サーバ描画を含む)と追加読み込み中は骨格を出す。
  // isLoading の初期値は false なので、settled を見ないとサーバ描画の HTML に骨格が入らず、
  // ハイドレーションまで一覧が空のままになる(PWA 起動やリロードで目立つ)
  const showSkeletons = !settled || isLoading;

  // 前に開いたときのこのタブの形。最初の読み込みの骨格を合わせるのに使う。
  // 絞り込み中は使わない(覚えているのは条件なしの一覧の形で、条件付きの一覧の形とは合わない)
  const { inuse: inuseShape, archived: archivedShape } = useDeckListShape();
  const rememberedShape = isFiltered ? null : isArchived ? archivedShape : inuseShape;
  const showEmptySkeleton = !settled && !error && rememberedShape?.length === 0;

  // 読み込み状態を親へ通知する(ヘッダーの出し分けと、デッキが1つも無い判定に使う)。
  const isEmpty = settled && !isLoading && !hasMore && items.length === 0;
  const hasItems = items.length > 0;

  // 次に開くときの骨格のために、いまの形を覚える。取得に失敗して空のときは覚えない。
  // 絞り込み中の形も覚えない(次に条件なしで開いたときの骨格が、絞り込んだ件数になってしまう)
  useEffect(() => {
    if (isFiltered || !settled || (!hasItems && !isEmpty)) return;

    rememberDeckList(
      isArchived ? "archived" : "inuse",
      items.map((item) => !!item.data.latest_deck_code?.code),
    );
  }, [isFiltered, settled, hasItems, isEmpty, isArchived, items]);

  useEffect(() => {
    onLoadStateChange?.({ isInitialLoaded: settled, isEmpty, hasItems, totalCount: settled ? totalCount : null });
  }, [settled, isEmpty, hasItems, totalCount, onLoadStateChange]);

  /*
   * 絞り込んで1件も無いとき、もう片方(利用中 ⇔ アーカイブ済み)に同じ条件で何件あるかを確かめる。
   *
   * 条件は両方の一覧に共通で効くので、「利用中には無いがアーカイブ済みにはある」ことがある
   * (使わなくなってアーカイブしたデッキを探すときなど)。あれば、その場から切り替えられるボタンを出す。
   * 無ければ何も足さない(切り替えた先でも0件、という無駄足を踏ませない)。
   * null は確かめていない・確かめられなかった(案内を出さないだけで、一覧には影響しない)。
   */
  const [otherSide, setOtherSide] = useState<{ count: number; orMore: boolean } | null>(null);
  const shouldCheckOtherSide = isEmpty && isFiltered && onSwitchStatus !== undefined;

  useEffect(() => {
    if (!shouldCheckOtherSide) return;

    let cancelled = false;
    (async () => {
      try {
        const page = await fetchDecks(!isArchived, "", filterQuery);
        if (cancelled) return;

        // 件数を返さない古い上流では、取れた1ページぶんの数で代える(続きがあれば「以上」)
        setOtherSide(
          page.total_count !== undefined
            ? { count: page.total_count, orMore: false }
            : { count: page.decks.length, orMore: page.has_next === true },
        );
      } catch (err) {
        console.error("Error checking the other deck list:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [shouldCheckOtherSide, isArchived, filterQuery]);

  return (
    <div className="flex flex-col items-center space-y-3 pb-3">
      {/* 一覧ヘッダー(状態切替・表示切替)。中身は親が決め、ここは位置だけを受け持つ。
          ヘッダーの直下に、position:fixed で貼り付ける（sticky だとスクロール中に間隔が揺れて見えるため。
          詳細は DeckViewToggleBar のコメント）。
          空状態の表示より前に置く: 固定バーの空き枠(useFixedBarAlignment)は「一覧の最初の要素」として
          位置を測るので、後ろに置くと空状態の高さぶん計算がずれてバーが浮く。 */}
      {header !== undefined && <DeckViewToggleBar>{header}</DeckViewToggleBar>}

      {/* 絞り込んで1件も無いとき。デッキの登録ではなく、条件を見直す道を出す(記録一覧と同じ見た目) */}
      {isEmpty && isFiltered && (
        <div className="flex flex-col items-center justify-center py-10 px-4 gap-4 text-center">
          <div className="p-4 rounded-full bg-default-100">
            <LuSearchX className="w-10 h-10 text-default-400" />
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-bold">条件に合うデッキはありません</p>
            <p className="text-sm text-default-500">
              {isArchived
                ? "アーカイブ済みのデッキの中から探しています。条件を変えるか、クリアしてください"
                : "利用中のデッキの中から探しています。条件を変えるか、クリアしてください"}
            </p>
          </div>
          {onClearFilter && (
            <Button size="sm" radius="full" variant="flat" className="font-bold" onPress={onClearFilter}>
              条件をクリア
            </Button>
          )}
          {/* もう片方の一覧には条件に合うデッキがあるとき。「条件をクリア」の下に足す
              (確かめ終えてから現れるので、上に足すと「条件をクリア」が指の下から動く) */}
          {onSwitchStatus && otherSide !== null && otherSide.count > 0 && (
            <div className="flex flex-col items-center gap-2 border-t border-default-200 pt-4">
              <p className="text-sm text-default-600">
                {isArchived ? "利用中" : "アーカイブ済み"}のデッキには
                <span className="font-bold">
                  {otherSide.count}件{otherSide.orMore ? "以上" : ""}
                </span>
                あります
              </p>
              <Button
                size="sm"
                radius="full"
                color="primary"
                variant="flat"
                className="font-bold"
                onPress={onSwitchStatus}
              >
                <LuArrowLeftRight className="text-sm" />
                {isArchived ? "利用中を見る" : "アーカイブ済みを見る"}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* 空状態 */}
      {isEmpty &&
        !isFiltered &&
        (isArchived ? (
          <DeckListEmptyArchived />
        ) : (
          <>
            <DeckListEmptyInUse onRegister={onOpen} />
            <CreateDeckModal
              deck_code=""
              isOpen={isOpen}
              onOpenChange={onOpenChange}
              onCreated={() => {
                onCreated?.();
              }}
            />
          </>
        ))}

      {/* 前に開いたとき0件だった一覧の骨格。カードの骨格を並べず、空状態と同じ大きさにする */}
      {showEmptySkeleton &&
        (isArchived ? <DeckListEmptyArchived skeleton /> : <DeckListEmptyInUse skeleton />)}

      {/* デッキの戦績(対戦数・勝率)だけが取れなかったとき。カード側は「取得できませんでした」と
          だけ出す(usageStatus)。取り直しのボタンをカードごとに並べず、一覧に1つだけ理由を出し、
          ここから取り直す(デッキの並び自体は出ているので、一覧ごと隠さない)。
          デッキが1つも無いときは出さない。載せる先が無く、空状態の邪魔になるだけなので */}
      {settled && usageFailed && items.length > 0 && (
        <div className="w-full">
          <FetchError
            message="デッキの戦績を取得できませんでした"
            onRetry={retryUsage}
            isRetrying={usageRetrying}
            compact
          />
        </div>
      )}

      {/* 一覧が空(isEmpty)のときはグリッドごと描かない。中身は無くても親の space-y-3 が
          空状態カードとの間に 12px の余白を作り、背の低い端末で1画面に収まらなくなる。
          取得失敗(error)は hasMore が残るので isEmpty にならず、FetchError はこの中で出せる */}
      {!isEmpty && !showEmptySkeleton && (
        <div
          className={`grid w-full ${
            view === "gallery"
              ? "gap-4 grid-cols-1 lg:grid-cols-2 lg:gap-x-6"
              : "gap-3 grid-cols-1"
          }`}
        >
          {settled &&
            items.map((deck, index) => (
              <DeckCard
                key={deck.data.id}
                // ギャラリー表示の先頭2枚は最初の画面に入り LCP になるので、遅延させず優先して読む
                priorityImage={view === "gallery" && index < 2}
                deckData={deck.data}
                deckcodeData={deck.data.latest_deck_code}
                refreshCount={refreshCount}
                deckUsageStat={deckUsageStats.get(deck.data.id) ?? null}
                // 戦績がまだ届いていない・取れなかったあいだは、カードに「対戦なし」と言わせない
                usageStatus={usageFailed ? "failed" : usageLoading ? "loading" : "ready"}
                kizunaLevel={kizunaDecks.get(deck.data.id)?.level ?? null}
                onRemove={handleRemove}
                enableShowDeckModal={true}
                view={view}
                isFavorited={isFavoritedDeck(deck.data)}
                onToggleFavorite={handleToggleFavorite}
                isFavoritePending={favoritePendingDeckId === deck.data.id}
              />
            ))}

          {/* ローディング表示 */}
          {/* ★ボタンは利用中のデッキにだけ出るため、骨格もタブに合わせる */}
          {/* 初回は前に開いたときの枚数に合わせる。続きの読み込みは何件増えるか分からない */}
          {showSkeletons && (
            <DeckCardSkeletons
              view={view}
              withFavorite={!isArchived}
              hasCodes={settled ? null : rememberedShape}
            />
          )}
          {settled && isLoading && (
            <div className="flex justify-center col-span-1 lg:col-span-2">
              <Spinner size="lg" className="pt-0" />
            </div>
          )}

          {/* 取得に失敗したときは、空の一覧を装わずに理由を出し、その場で取り直せるようにする。
            既に読み込めているデッキはそのまま残し、続きの取得だけをやり直す。 */}
          {settled && error && !isLoading && (
            <div className="col-span-1 lg:col-span-2">
              <FetchError
                message={
                  items.length === 0
                    ? "デッキ一覧の取得に失敗しました"
                    : "続きのデッキの取得に失敗しました"
                }
                onRetry={loadMore}
              />
            </div>
          )}

          {settled && !isLoading && !error && hasMore && (
            <div className="flex justify-center col-span-1 lg:col-span-2">
              <Button
                size="sm"
                radius="full"
                onPress={loadMore}
                // 1ページ目の取り直し中は押せない(押しても何も起きないより、待つことが分かるほうがよい)
                isDisabled={isRefreshing}
                className="w-48 max-w-full"
              >
                <div className="flex items-center gap-1">
                  <span className="text-xs">
                    <LuCirclePlus />
                  </span>
                  <span className="font-bold text-xs">更に読み込む</span>
                </div>
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
