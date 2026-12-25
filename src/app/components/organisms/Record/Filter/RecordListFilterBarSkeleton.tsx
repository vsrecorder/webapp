import { Skeleton } from "@heroui/react";

import { LuSlidersHorizontal } from "react-icons/lu";

import {
  LIST_FILTER_BUTTON_ICON,
  LIST_FILTER_BUTTON_INNER,
  LIST_FILTER_CHIP_BASE,
} from "@app/components/molecules/ListFilter/listFilterChipLayout";
import {
  RECORD_LIST_FILTER_BAR_BLEED,
  RECORD_LIST_FILTER_BAR_BOX,
  RECORD_LIST_FILTER_BAR_COLUMN,
  RECORD_LIST_FILTER_BAR_ROW,
  RECORD_LIST_FILTER_BAR_SLOT,
} from "@app/components/organisms/Record/Filter/recordListFilterBarLayout";

/*
 * 記録一覧の絞り込みバー(RecordListFilterBar)の骨格。/records の loading.tsx で使う。
 *
 * 実物と同じ包み・行(recordListFilterBarLayout)とボタンの中身を見えないまま置いて、幅と高さを実物に合わせる。
 * 骨格は貼り付けない(流れの中のまま)。寸法は実物が貼り付いたときと同じ位置になる。
 * これが無いと、読み込みが終わってバーが現れた瞬間に一覧全体が 40px 下にずれる。
 * 条件のチップは URL しだいで骨格からは読めないので、ボタンだけを置く(チップは同じ行に並ぶので高さは変わらない)。
 */
export default function RecordListFilterBarSkeleton() {
  return (
    <div className={RECORD_LIST_FILTER_BAR_COLUMN}>
      <div className={RECORD_LIST_FILTER_BAR_BLEED}>
        <div aria-hidden className={RECORD_LIST_FILTER_BAR_SLOT} />
        <div className={RECORD_LIST_FILTER_BAR_BOX}>
          <div className={RECORD_LIST_FILTER_BAR_ROW}>
            <Skeleton className="shrink-0 rounded-full">
              {/* 寸法を取るためだけの中身(Skeleton が見えなくする) */}
              <div aria-hidden className={`${LIST_FILTER_CHIP_BASE} ${LIST_FILTER_BUTTON_INNER}`}>
                <LuSlidersHorizontal className={LIST_FILTER_BUTTON_ICON} />
                絞り込み
              </div>
            </Skeleton>
          </div>
        </div>
      </div>
    </div>
  );
}
