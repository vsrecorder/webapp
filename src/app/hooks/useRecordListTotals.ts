import { useCallback, useState } from "react";

type Params = {
  // 表示中のタブ(Records の event_type と同じ値)
  tab: string;
  // 絞り込みの条件のキー(recordListFilterKey)。変わったら、覚えていた件数を捨てる
  filterKey: string;
  // 一覧の持ち主(デッキの記録一覧ならデッキの ID)。変わったら、薄く出していた前の件数も捨てる
  ownerKey?: string;
  // サーバで取った1ページ目の件数(そのタブ・その条件の一覧のものだけ渡す)。あれば最初から出せる
  initial?: { tab: string; total: number | undefined };
};

/*
 * 記録一覧の絞り込みのバーに出す件数(記録一覧・デッキ詳細の記録一覧・デッキの記録一覧モーダルで共通)。
 *
 * 件数は各タブの一覧(Records)が onTotalCountChange で通知する(読み込み中は null)。
 * ここではタブごとに覚え、表示中のタブの件数をバーへ渡す。
 *
 *   total        … バーに出す件数。まだ1度も分かっていなければ null(何も出さない)
 *   isTotalStale … total が、いま読み込み中の一覧のものではない(長引けば薄くする)
 *
 * 読み込み中(null)の間は、最後に出していた件数を持ち続ける。消すと、右に並ぶチップが件数の幅だけ左右に動く。
 * 件数を返さない古い上流では、どのタブも null のままで何も出ない。
 */
export function useRecordListTotals({ tab, filterKey, ownerKey = "", initial }: Params) {
  const [totals, setTotals] = useState<Record<string, number | null>>(() =>
    initial && initial.total !== undefined ? { [initial.tab]: initial.total } : {},
  );
  const [shown, setShown] = useState<number | null>(() => totals[tab] ?? null);

  /*
   * 条件・持ち主が変わったら、覚えていた件数を捨てる。マウントを外したタブは通知し直さないので、
   * 残すと次にそのタブを開いたときに前の条件の件数が(読み込みを待たずに)出る。
   * 描画中に合わせるので、前の条件の件数が新しい条件のものとして一瞬出ることはない
   */
  const [counted, setCounted] = useState({ filterKey, ownerKey });
  if (counted.filterKey !== filterKey || counted.ownerKey !== ownerKey) {
    setCounted({ filterKey, ownerKey });
    setTotals({});
    // 別の持ち主(別のデッキ)の件数は、薄くしても出さない
    if (counted.ownerKey !== ownerKey) setShown(null);
  }

  const current = totals[tab] ?? null;
  if (current !== null && current !== shown) setShown(current);

  // 一覧(Records)からの通知。2つ目の引数は、通知した一覧の event_type
  const onTotalCountChange = useCallback((totalCount: number | null, eventType: string) => {
    setTotals((prev) => (prev[eventType] === totalCount ? prev : { ...prev, [eventType]: totalCount }));
  }, []);

  return { total: shown, isTotalStale: current === null, onTotalCountChange };
}
