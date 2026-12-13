"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useSearchParams } from "next/navigation";

import {
  EMPTY_RECORD_LIST_FILTER,
  RECORD_LIST_FILTER_KEYS,
  RecordListFilter,
  parseRecordListFilter,
  recordListFilterKey,
  recordListFilterToSearchParams,
} from "@app/utils/recordListFilter";

type Options = {
  // サーバが読んだ条件。URL を読めないとき(useSearchParams が null)だけ使う
  initialFilter?: RecordListFilter;
  // 使用デッキが決まっている一覧(デッキの詳細ページ)。URL に使用デッキの条件があっても読まず、書かない
  fixedDeck?: boolean;
  // 条件を変えた直後に呼ぶ(一覧の先頭へスクロールを戻す、など)
  onApplied?: () => void;
};

// 使用デッキの条件を外す(fixedDeck)
function withoutDeck(filter: RecordListFilter): RecordListFilter {
  return filter.deck === "" && filter.decks === "" ? filter : { ...filter, deck: "", decks: "" };
}

/*
 * 記録一覧の絞り込みの条件を、URL のクエリに持つ(記録一覧ページ・デッキの詳細ページの記録一覧)。
 *
 * 条件を URL に書いておくと、詳細から戻ったときやリロードしたときに同じ条件の一覧になる。
 * 履歴は積まない(replaceState)。戻るで条件を1つずつ遡るより、一覧に入る前の画面へ戻れるほうが
 * 期待に合うため。条件以外のクエリ(utm など)は残す。
 */
export function useRecordListFilterInUrl({
  initialFilter = EMPTY_RECORD_LIST_FILTER,
  fixedDeck = false,
  onApplied,
}: Options = {}) {
  /*
   * 初期値は props(サーバが読んだ条件)ではなく、いまの URL から読む。
   * 条件を変えたあと詳細へ進んで「戻る」と、Next は最初に描いたときの内容(古い initialFilter)を
   * 使い回すことがあり、URL は新しい条件なのに一覧は古い条件で描かれていた(手元で確認)。
   * useSearchParams はサーバ描画でもリクエストの URL を返すので、ハイドレーションでずれない。
   */
  const searchParams = useSearchParams();
  const urlFilter = useMemo(() => {
    if (!searchParams) return null;
    const parsed = parseRecordListFilter((key) => searchParams.get(key));
    return fixedDeck ? withoutDeck(parsed) : parsed;
  }, [searchParams, fixedDeck]);
  const urlFilterKey = urlFilter ? recordListFilterKey(urlFilter) : null;
  const [filter, setFilter] = useState<RecordListFilter>(
    () => urlFilter ?? (fixedDeck ? withoutDeck(initialFilter) : initialFilter),
  );
  const filterKey = recordListFilterKey(filter);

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
    if (urlFilter && urlFilterKey !== filterKey) setFilter(urlFilter);
  }

  // この画面が出ているか。シートを閉じ終えるのを待つ間に画面が外れたら、条件を反映しない
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // 呼ばれた時点の onApplied を使う(渡す側が毎回作り直しても applyFilter を作り直さない)
  const onAppliedRef = useRef(onApplied);
  useEffect(() => {
    onAppliedRef.current = onApplied;
  }, [onApplied]);

  const applyFilter = useCallback(
    (requested: RecordListFilter) => {
      // 待ちの間にほかのページへ移っていたら、そのページの URL に条件を書いてしまう
      if (!mountedRef.current) return;
      const next = fixedDeck ? withoutDeck(requested) : requested;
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
      onAppliedRef.current?.();
    },
    [filterKey, fixedDeck],
  );

  const clearFilter = useCallback(() => applyFilter(EMPTY_RECORD_LIST_FILTER), [applyFilter]);

  return { filter, filterKey, applyFilter, clearFilter };
}
