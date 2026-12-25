"use client";

import { LuSlidersHorizontal, LuX } from "react-icons/lu";

import {
  LIST_FILTER_BUTTON_ICON,
  LIST_FILTER_BUTTON_INNER,
  LIST_FILTER_CHIP_BASE,
} from "@app/components/molecules/ListFilter/listFilterChipLayout";

/*
 * チップの列のスクロール。横にだけ送れる列にする(縦は外の一覧へ渡す)。
 *
 * overflow-y-hidden も付ける。overflow-x-auto だけだと overflow-y も auto に計算されて縦のスクロールの箱になり、
 * iOS ではチップが横にあふれている間、列の上から始めた縦のフリックをこの列が受け取ってチップが上下に跳ねていた
 * (デッキの記録一覧モーダルで報告。モーダルの中では react-aria が全要素に overscroll-behavior: contain を
 * 付けるので、外の一覧へ渡らない)。DeckCardDetailRow のカードの列と同じ対策。
 * overscroll-x-contain は、横の端まで送ったときにモーダルの外枠・ページへ伝えないため。
 * overscroll-y-auto は、列の上から始めた縦の動きを外の一覧へ渡すため(モーダルの中では react-aria が
 * 全要素に contain を付け、WebKit は contain の向きを親へ渡さない。縦は明示して auto に戻す)
 */
export const LIST_FILTER_CHIP_ROW_SCROLL =
  "overflow-x-auto overflow-y-hidden overscroll-x-contain overscroll-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

// 効いている条件のチップ1つ。key は並びの中で一意、label は表示とボタンの名前に使う
export type ListFilterChip = { key: string; label: string };

type Props = {
  // 効いている条件の数(絞り込みボタンのバッジ)
  count: number;
  chips: readonly ListFilterChip[];
  // 「絞り込み」(シートを開く)
  onOpen: () => void;
  // チップの ×(その条件だけ外す)
  onRemove: (chip: ListFilterChip) => void;
  // 「すべて解除」
  onClearAll: () => void;
};

/*
 * 一覧の絞り込みのバーの中身。左に「絞り込み」(シートを開く)、右に効いている条件のチップ。
 * チップの × でその条件だけ外せる。条件が2つ以上なら末尾に「すべて解除」を出す。
 * 並べる列(スクロール・貼り付け)は呼び出し側が受け持つ。記録一覧とデッキ一覧で共通。
 */
export default function ListFilterChipRow({ count, chips, onOpen, onRemove, onClearAll }: Props) {
  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        aria-label={count > 0 ? `絞り込み(${count}件の条件)` : "絞り込み"}
        className={`${LIST_FILTER_CHIP_BASE} ${LIST_FILTER_BUTTON_INNER} active:opacity-70 ${
          count > 0 ? "bg-primary text-white" : "bg-default-100 text-default-600"
        }`}
      >
        <LuSlidersHorizontal className={LIST_FILTER_BUTTON_ICON} />
        絞り込み
        {count > 0 && (
          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] text-primary">
            {count}
          </span>
        )}
      </button>

      {chips.map((chip) => (
        <span
          key={chip.key}
          className={`${LIST_FILTER_CHIP_BASE} max-w-[14rem] gap-0.5 bg-primary/10 pl-2.5 pr-0.5 text-primary`}
        >
          <span className="truncate">{chip.label}</span>
          <button
            type="button"
            aria-label={`${chip.label}の条件を外す`}
            onClick={() => onRemove(chip)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full active:bg-primary/20"
          >
            <LuX className="text-xs" />
          </button>
        </span>
      ))}

      {chips.length >= 2 && (
        <button
          type="button"
          onClick={onClearAll}
          className={`${LIST_FILTER_CHIP_BASE} px-2.5 text-default-500 underline underline-offset-2 active:opacity-70`}
        >
          すべて解除
        </button>
      )}
    </>
  );
}
