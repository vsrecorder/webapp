import { Skeleton } from "@heroui/react";

import { LuArrowDownUp, LuSlidersHorizontal } from "react-icons/lu";

import {
  LIST_FILTER_BUTTON_ICON,
  LIST_FILTER_BUTTON_INNER,
  LIST_FILTER_CHIP_BASE,
} from "@app/components/molecules/ListFilter/listFilterChipLayout";
import { DECK_LIST_FILTER_BAR_ROW } from "@app/components/organisms/Deck/Filter/deckListFilterBarLayout";
import {
  DECK_LIST_SORT_BUTTON,
  DECK_LIST_SORT_LABEL,
} from "@app/components/organisms/Deck/Filter/DeckListSortButton";

import { DeckListSort, deckListSortShortLabel } from "@app/utils/deckListPrefs";

/*
 * デッキ一覧の絞り込みバー(DeckListFilterBar)の骨格。/decks の loading.tsx(DeckListPageSkeleton)で使う。
 *
 * 実物と同じ行(deckListFilterBarLayout)に、ボタンの中身を見えないまま置いて、幅と高さを実物に合わせる。
 * これが無いと、読み込みが終わってバーが現れた瞬間に一覧全体が1行ぶん下にずれる。
 * 条件のチップは URL しだいで骨格からは読めないので、ボタンだけを置く(チップは同じ行に並ぶので高さは変わらない)。
 * 右端には並び順のボタンの骨格を置く。名前の長さは並び順で違うので、cookie から読んだ並び順(sort)で合わせる。
 */
export default function DeckListFilterBarSkeleton({ sort = "" }: { sort?: DeckListSort }) {
  return (
    <div className={`${DECK_LIST_FILTER_BAR_ROW} justify-between`}>
      <Skeleton className="shrink-0 rounded-full">
        {/* 寸法を取るためだけの中身(Skeleton が見えなくする) */}
        <div aria-hidden className={`${LIST_FILTER_CHIP_BASE} ${LIST_FILTER_BUTTON_INNER}`}>
          <LuSlidersHorizontal className={LIST_FILTER_BUTTON_ICON} />
          絞り込み
        </div>
      </Skeleton>
      <Skeleton className="shrink-0 rounded-full">
        <div aria-hidden className={DECK_LIST_SORT_BUTTON}>
          <LuArrowDownUp className={LIST_FILTER_BUTTON_ICON} />
          <span className={DECK_LIST_SORT_LABEL}>{deckListSortShortLabel(sort)}</span>
        </div>
      </Skeleton>
    </div>
  );
}
