"use client";

import { LuArrowDownUp } from "react-icons/lu";

import {
  LIST_FILTER_BUTTON_ICON,
  LIST_FILTER_BUTTON_INNER,
  LIST_FILTER_CHIP_BASE,
  LIST_FILTER_HIT_BELOW,
} from "@app/components/molecules/ListFilter/listFilterChipLayout";

import { DeckListSort, deckListSortShortLabel } from "@app/utils/deckListPrefs";

// ボタンの形(実物と骨格で共有する。寸法は絞り込みのボタンと同じ)
export const DECK_LIST_SORT_BUTTON = `${LIST_FILTER_CHIP_BASE} ${LIST_FILTER_BUTTON_INNER}`;
/*
 * 並び順の名前(実物と骨格で共有する)。幅 360px 未満の画面ではアイコンだけにする。
 * 名前まで出すと(「最近使った順」で 102px)、320px の画面でチップの列に 60px ほどしか残らない。
 * 名前はボタンの aria-label とシートで分かる。
 * Tailwind の max-[360px] は「360px 未満」(width < 360px)。359 と書くと、ちょうど 359px の幅で隠れない
 */
export const DECK_LIST_SORT_LABEL = "max-[360px]:hidden";

type Props = {
  sort: DeckListSort;
  // 並び順のシートを開く
  onOpen: () => void;
};

/*
 * デッキ一覧の並び順のボタン。絞り込みのバーの右端に置き、いまの並び順を名前で出す。
 * 押すと並び順のシート(DeckListSortSheet)が開く。既定(登録が新しい順)以外を選んでいる間は色を付ける。
 */
export default function DeckListSortButton({ sort, onOpen }: Props) {
  const label = deckListSortShortLabel(sort);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`並び順(${label})`}
      className={`${DECK_LIST_SORT_BUTTON} ${LIST_FILTER_HIT_BELOW} active:opacity-70 ${
        sort ? "bg-primary/10 text-primary" : "bg-default-100 text-default-600"
      }`}
    >
      <LuArrowDownUp className={LIST_FILTER_BUTTON_ICON} />
      <span className={DECK_LIST_SORT_LABEL}>{label}</span>
    </button>
  );
}
