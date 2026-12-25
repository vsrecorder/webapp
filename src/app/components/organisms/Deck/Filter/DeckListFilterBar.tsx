"use client";

import ListFilterChipRow, {
  LIST_FILTER_CHIP_ROW_SCROLL,
  ListFilterChip,
} from "@app/components/molecules/ListFilter/ListFilterChipRow";
import {
  DECK_LIST_FILTER_BAR_CHIPS,
  DECK_LIST_FILTER_BAR_ROW,
} from "@app/components/organisms/Deck/Filter/deckListFilterBarLayout";
import DeckListSortButton from "@app/components/organisms/Deck/Filter/DeckListSortButton";
import { useDeckListFilterOptions } from "@app/components/organisms/Deck/Filter/useDeckListFilterOptions";

import { scrollEdgeFadeStyle, useScrollEdges } from "@app/hooks/useScrollEdges";

import {
  DeckListFilter,
  EMPTY_DECK_LIST_FILTER,
  countDeckListFilter,
  deckListUsageLabel,
} from "@app/utils/deckListFilter";
import { DeckListSort } from "@app/utils/deckListPrefs";
import { EMPTY_LIST_FILTER_PERIOD, joinRecordListTagIds, recordListTagIds } from "@app/utils/recordListFilter";

// チップと、× で外す条件
type ChipItem = ListFilterChip & { clear: Partial<DeckListFilter> };

type Props = {
  userId: string;
  filter: DeckListFilter;
  // チップの × と「すべて解除」で条件を変える
  onChange: (filter: DeckListFilter) => void;
  // 「絞り込み」(シートを開く)
  onOpen: () => void;
  // いまの条件に当たるデッキの件数(表示中の側)。分からなければ null
  total?: number | null;
  // 件数が、いま読み込み中の一覧のものではないか(条件・タブ・並びを変えた直後)
  isTotalStale?: boolean;
  // 並び順と、そのシートを開く処理
  sort: DeckListSort;
  onOpenSort: () => void;
};

/*
 * デッキ一覧の絞り込みのバー。左に「絞り込み」(シートを開く)と件数、続けて効いている条件のチップ。
 * チップの × でその条件だけ外せる。条件が2つ以上なら末尾に「すべて解除」を出す(記録一覧と同じ)。
 * 右端には並び順のボタンを置く(チップが増えて横に送っても、右端に残る)。
 *
 * 一覧ヘッダー(DeckViewToggleBar。position:fixed)の2段目に置くので、一覧をスクロールしても見え続ける。
 * 貼り付けと横位置は置き場が受け持ち、ここは行だけを描く(寸法は deckListFilterBarLayout)。
 *
 * シート(DeckListFilterSheet・DeckListSortSheet)はここに持たず、置き場(templates/Decks)が一覧の外に置く。
 * ヘッダーは一覧(Decks)の中に描かれ、一覧は条件が変わるたびに作り直される。シートをここに持つと、
 * 「この条件で表示」で閉じていく途中のシートが、一覧の作り直しに巻き込まれて途中で消える。
 */
export default function DeckListFilterBar({
  userId,
  filter,
  onChange,
  onOpen,
  total = null,
  isTotalStale = false,
  sort,
  onOpenSort,
}: Props) {
  // チップが画面の幅に収まらないと横にスクロールする。先がある側の端をフェードさせる
  const [rowRef, rowEdges] = useScrollEdges<HTMLDivElement>("x");

  // チップに名前を出すため、URL から来た条件の項目だけ選択肢を取る(シートを開く前でも)
  const { environmentOptions, markOptions, tagOptions } = useDeckListFilterOptions({
    userId,
    enabled: false,
    needEnvironments: filter.env !== "",
    // シーズンは名前を一覧から引かない(recordListSeasonLabel)
    needMarks: filter.mark !== "",
    needTags: filter.tag !== "",
  });

  const chips: ChipItem[] = [];
  // 記録での使用は、期間ごと1つのチップにする("2026年11月に使った")。× で期間も一緒に外す
  if (filter.usage) {
    chips.push({
      key: "usage",
      label: deckListUsageLabel(filter, {
        env: environmentOptions.find((option) => option.id === filter.env)?.title,
        mark: markOptions.find((option) => option.id === filter.mark)?.marks,
      }),
      clear: { usage: "", ...EMPTY_LIST_FILTER_PERIOD },
    });
  }
  // タグは1つずつチップにする(× でそのタグだけ外す)
  const tagIds = recordListTagIds(filter);
  for (const tagId of tagIds) {
    const tag = tagOptions.find((option) => option.id === tagId);
    chips.push({
      key: `tag:${tagId}`,
      label: tag?.name ?? "タグ",
      clear: { tag: joinRecordListTagIds(tagIds.filter((id) => id !== tagId)) },
    });
  }
  if (filter.q) {
    chips.push({ key: "q", label: `「${filter.q}」`, clear: { q: "" } });
  }

  return (
    <div className={DECK_LIST_FILTER_BAR_ROW}>
      <div
        ref={rowRef}
        style={scrollEdgeFadeStyle("x", rowEdges, 28)}
        className={`${DECK_LIST_FILTER_BAR_CHIPS} ${LIST_FILTER_CHIP_ROW_SCROLL}`}
      >
        <ListFilterChipRow
          count={countDeckListFilter(filter)}
          chips={chips}
          onOpen={onOpen}
          onRemove={(chip) => onChange({ ...filter, ...chips.find((item) => item.key === chip.key)?.clear })}
          onClearAll={() => onChange(EMPTY_DECK_LIST_FILTER)}
          total={total}
          isTotalStale={isTotalStale}
          hitBelow
        />
      </div>
      <DeckListSortButton sort={sort} onOpen={onOpenSort} />
    </div>
  );
}
