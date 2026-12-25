import { Skeleton } from "@heroui/react";

import { LuSlidersHorizontal } from "react-icons/lu";

import { DECK_LIST_FILTER_BAR_ROW } from "@app/components/organisms/Deck/Filter/deckListFilterBarLayout";

/*
 * デッキ一覧の絞り込みバー(DeckListFilterBar)の骨格。/decks の loading.tsx(DeckListPageSkeleton)で使う。
 *
 * 実物と同じ行(deckListFilterBarLayout)に、ボタンの中身を見えないまま置いて、幅と高さを実物に合わせる。
 * これが無いと、読み込みが終わってバーが現れた瞬間に一覧全体が1行ぶん下にずれる。
 * 条件のチップは URL しだいで骨格からは読めないので、ボタンだけを置く(チップは同じ行に並ぶので高さは変わらない)。
 */
export default function DeckListFilterBarSkeleton() {
  return (
    <div className={DECK_LIST_FILTER_BAR_ROW}>
      <Skeleton className="shrink-0 rounded-full">
        {/* 寸法を取るためだけの中身(Skeleton が見えなくする) */}
        <div aria-hidden className="flex h-8 items-center gap-1.5 px-3 text-xs font-bold">
          <LuSlidersHorizontal className="text-sm" />
          絞り込み
        </div>
      </Skeleton>
    </div>
  );
}
