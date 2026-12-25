"use client";

import { ListFilterUrlCodec, useListFilterInUrl } from "@app/hooks/useListFilterInUrl";

import {
  DECK_LIST_FILTER_KEYS,
  DeckListFilter,
  EMPTY_DECK_LIST_FILTER,
  deckListFilterToSearchParams,
  parseDeckListFilter,
} from "@app/utils/deckListFilter";

type Options = {
  // サーバが読んだ条件。URL を読めないとき(useSearchParams が null)だけ使う
  initialFilter?: DeckListFilter;
  // 条件を変えた直後に呼ぶ(一覧の先頭へスクロールを戻す、など)
  onApplied?: () => void;
};

const DECK_CODEC: ListFilterUrlCodec<DeckListFilter> = {
  keys: DECK_LIST_FILTER_KEYS,
  parse: parseDeckListFilter,
  toSearchParams: deckListFilterToSearchParams,
  empty: EMPTY_DECK_LIST_FILTER,
};

/*
 * デッキ一覧の絞り込みの条件を、URL のクエリに持つ。
 * URL の読み書きと、URL からの合わせ直しは useListFilterInUrl(記録一覧と共通)。
 */
export function useDeckListFilterInUrl({ initialFilter = EMPTY_DECK_LIST_FILTER, onApplied }: Options = {}) {
  return useListFilterInUrl(DECK_CODEC, { initialFilter, onApplied });
}
