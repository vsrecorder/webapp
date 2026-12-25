"use client";

import { ListFilterUrlCodec, useListFilterInUrl } from "@app/hooks/useListFilterInUrl";

import {
  EMPTY_RECORD_LIST_FILTER,
  RECORD_LIST_FILTER_KEYS,
  RecordListFilter,
  parseRecordListFilter,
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

const RECORD_CODEC: ListFilterUrlCodec<RecordListFilter> = {
  keys: RECORD_LIST_FILTER_KEYS,
  parse: parseRecordListFilter,
  toSearchParams: recordListFilterToSearchParams,
  empty: EMPTY_RECORD_LIST_FILTER,
};

// 使用デッキの条件を読まず、書かない(消すキーには含めたままにして、URL に残っていた分は書き換えのときに落とす)
const RECORD_FIXED_DECK_CODEC: ListFilterUrlCodec<RecordListFilter> = {
  ...RECORD_CODEC,
  parse: (get) => withoutDeck(parseRecordListFilter(get)),
  toSearchParams: (filter) => recordListFilterToSearchParams(withoutDeck(filter)),
};

/*
 * 記録一覧の絞り込みの条件を、URL のクエリに持つ(記録一覧ページ・デッキの詳細ページの記録一覧)。
 * URL の読み書きと、URL からの合わせ直しは useListFilterInUrl(デッキ一覧と共通)。
 */
export function useRecordListFilterInUrl({
  initialFilter = EMPTY_RECORD_LIST_FILTER,
  fixedDeck = false,
  onApplied,
}: Options = {}) {
  return useListFilterInUrl(fixedDeck ? RECORD_FIXED_DECK_CODEC : RECORD_CODEC, {
    initialFilter: fixedDeck ? withoutDeck(initialFilter) : initialFilter,
    onApplied,
  });
}
