"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useSearchParams } from "next/navigation";

// 一覧の絞り込みの条件(T)と URL のクエリの対応。部品の外で1つ作り、同じものを渡し続けること
// (描画のたびに作り直すと、URL から読んだ条件も毎回作り直しになる)
export type ListFilterUrlCodec<T> = {
  // 条件が使うクエリのキー。書き換えるときは、まずこれらを消してから書く(ほかのクエリは残す)
  keys: readonly string[];
  // クエリから条件を読む(形の合わない値は捨てる)
  parse: (get: (key: string) => string | null) => T;
  // 条件をクエリにする(空の条件は書かない)。同じ条件なら同じ並びにする(文字列にして比較に使う)
  toSearchParams: (filter: T) => URLSearchParams;
  // 条件なし
  empty: T;
};

type Options<T> = {
  // サーバが読んだ条件。URL を読めないとき(useSearchParams が null)だけ使う
  initialFilter?: T;
  // 条件を変えた直後に呼ぶ(一覧の先頭へスクロールを戻す、など)
  onApplied?: () => void;
};

/*
 * 一覧の絞り込みの条件を、URL のクエリに持つ(記録一覧・デッキの詳細ページの記録一覧・デッキ一覧)。
 *
 * 条件を URL に書いておくと、詳細から戻ったときやリロードしたときに同じ条件の一覧になる。
 * 履歴は積まない(replaceState)。戻るで条件を1つずつ遡るより、一覧に入る前の画面へ戻れるほうが
 * 期待に合うため。条件以外のクエリ(utm など)は残す。
 */
export function useListFilterInUrl<T>(codec: ListFilterUrlCodec<T>, { initialFilter, onApplied }: Options<T> = {}) {
  const keyOf = useCallback((filter: T) => codec.toSearchParams(filter).toString(), [codec]);

  /*
   * 初期値は props(サーバが読んだ条件)ではなく、いまの URL から読む。
   * 条件を変えたあと詳細へ進んで「戻る」と、Next は最初に描いたときの内容(古い initialFilter)を
   * 使い回すことがあり、URL は新しい条件なのに一覧は古い条件で描かれていた(手元で確認)。
   * useSearchParams はサーバ描画でもリクエストの URL を返すので、ハイドレーションでずれない。
   */
  const searchParams = useSearchParams();
  const urlFilter = useMemo(
    () => (searchParams ? codec.parse((key) => searchParams.get(key)) : null),
    [searchParams, codec],
  );
  const urlFilterKey = urlFilter ? keyOf(urlFilter) : null;
  const [filter, setFilter] = useState<T>(() => urlFilter ?? initialFilter ?? codec.empty);
  const filterKey = keyOf(filter);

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
    (requested: T) => {
      // 待ちの間にほかのページへ移っていたら、そのページの URL に条件を書いてしまう
      if (!mountedRef.current) return;
      // いったんクエリにして読み直し、URL に書ける形にそろえる(読まない条件を落とす、など)
      const requestedParams = codec.toSearchParams(requested);
      const next = codec.parse((key) => requestedParams.get(key));
      if (keyOf(next) === filterKey) return;

      const url = new URL(window.location.href);
      for (const key of codec.keys) url.searchParams.delete(key);
      for (const [key, value] of codec.toSearchParams(next)) {
        url.searchParams.set(key, value);
      }
      // state は null で渡す。window.history.state(Next の __NA 付き)を渡すと Next は自分の
      // 書き込みとみなして router の URL を更新せず、次に router の状態が変わったときに
      // 元の URL へ書き戻してしまう(手元で確認)。null なら Next が内部の状態を写したうえで URL を取り込む
      window.history.replaceState(null, "", url.toString());

      setFilter(next);
      onAppliedRef.current?.();
    },
    [codec, keyOf, filterKey],
  );

  const clearFilter = useCallback(() => applyFilter(codec.empty), [applyFilter, codec]);

  return { filter, filterKey, applyFilter, clearFilter };
}
