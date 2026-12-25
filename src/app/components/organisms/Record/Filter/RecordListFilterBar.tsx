"use client";

import { useCallback, useRef } from "react";

import { useDisclosure } from "@heroui/react";

import ListFilterChipRow, {
  LIST_FILTER_CHIP_ROW_SCROLL,
  ListFilterChip,
} from "@app/components/molecules/ListFilter/ListFilterChipRow";
import RecordListFilterSheet from "@app/components/organisms/Record/Filter/RecordListFilterSheet";
import { useRecordListFilterOptions } from "@app/components/organisms/Record/Filter/useRecordListFilterOptions";

import { useFixedBarAlignment } from "@app/hooks/useFixedBarAlignment";
import { useHorizontalOverflow } from "@app/hooks/useHorizontalOverflow";
import { scrollEdgeFadeStyle, useScrollEdges } from "@app/hooks/useScrollEdges";
import {
  RECORD_LIST_FILTER_BAR_BLEED,
  RECORD_LIST_FILTER_BAR_BOX,
  RECORD_LIST_FILTER_BAR_ROW,
  RECORD_LIST_FILTER_BAR_SLOT,
} from "@app/components/organisms/Record/Filter/recordListFilterBarLayout";

import { RecordsTab } from "@app/utils/recordListPrefs";
import {
  EMPTY_RECORD_LIST_FILTER,
  RecordListFilter,
  countRecordListFilter,
  joinRecordListTagIds,
  officialEventTypeLabel,
  recordListEnvironmentFallbackLabel,
  recordListMonthLabel,
  recordListDeckStatusLabel,
  recordListMarkFallbackLabel,
  recordListRegulationLabel,
  recordListStatsLabel,
  recordListSeasonLabel,
  recordListTagIds,
  recordListYearLabel,
} from "@app/utils/recordListFilter";

// チップと、× で外す条件
type ChipItem = ListFilterChip & { clear: Partial<RecordListFilter> };

type Props = {
  userId: string;
  filter: RecordListFilter;
  tab: RecordsTab;
  onChange: (filter: RecordListFilter) => void;
  /*
   * page: 記録一覧ページ。タブの直下に position:fixed で貼り付ける(寸法は recordListFilterBarLayout)。
   * inline: モーダルの中(デッキの記録一覧)。流れの中に置き、貼り付けは置き場(sticky)に任せる。
   *   チップはページと同じく横スクロールの1行(運営者の指示)。
   *
   * チップの列は overflow-y-hidden も付ける(CHIP_ROW_SCROLL)。overflow-x-auto だけだと overflow-y も
   * auto に計算されて縦のスクロールの箱になり、iOS ではチップが横にあふれている間、列の上から始めた
   * 縦のフリックをこの列が受け取ってチップが上下に跳ねていた(デッキの記録一覧モーダルで報告。
   * モーダルの中では react-aria が全要素に overscroll-behavior: contain を付けるので、外の一覧へ渡らない)。
   * DeckCardDetailRow のカードの列と同じ対策
   *
   * inline では、チップが収まっていて列がはみ出していない間は overflow を外す(CHIP_ROW_STILL)。
   * モーダルの中では、overflow の指定を持つのにはみ出していない要素から始めたスワイプを react-aria
   * (usePreventScroll)が止めるので、「絞り込み」の右の空きに指を置くと一覧が縦に動かなかった。
   * HScrollRow と同じ対策。page は、シートを開いていない間はこの止める処理が動かないのでそのまま
   */
  placement?: "page" | "inline";
  // デッキが決まっている一覧(デッキの記録一覧モーダル)なら、そのデッキの ID。シートに使用デッキの項目を出さない
  deckId?: string;
  // いまの条件に当たる記録の件数(表示中のタブ)。分からなければ null・未指定(出さない)
  total?: number | null;
  // 件数が、いま読み込み中の一覧のものではないか(条件やタブを変えた直後の、前の件数)
  isTotalStale?: boolean;
};

// チップの列のスクロール(横にだけ送れる列。理由は ListFilterChipRow の定義を参照)
const CHIP_ROW_SCROLL = LIST_FILTER_CHIP_ROW_SCROLL;

// はみ出していない間の列(inline だけ)。両方の向きを visible にして、スクロールの箱でなくす。
// 片方だけ visible にしても、もう片方が hidden・auto なら CSS の決まりで auto に計算され、箱のまま残る
const CHIP_ROW_STILL = "overflow-visible";

/*
 * 記録一覧の絞り込みのバー。左に「絞り込み」(シートを開く)と件数、右に効いている条件のチップ。
 * チップの × でその条件だけ外せる。条件が2つ以上なら末尾に「すべて解除」を出す。
 *
 * タブの直下に貼り付き、一覧をスクロールしても見え続ける(寸法は recordListFilterBarLayout)。
 * デッキの記録一覧モーダルでは placement="inline" で使う。
 */
export default function RecordListFilterBar({
  userId,
  filter,
  tab,
  onChange,
  placement = "page",
  deckId,
  total = null,
  isTotalStale = false,
}: Props) {
  const { isOpen, onOpen, onOpenChange, onClose } = useDisclosure();

  // position:fixed で貼り付ける。横位置・横幅と、抜けたぶんの高さは流れの中の空き枠で合わせる
  const { slotRef, barRef, slotHeight } = useFixedBarAlignment();

  // チップが画面の幅に収まらないと横にスクロールする。先がある側の端をフェードさせる
  const [rowRef, rowEdges] = useScrollEdges<HTMLDivElement>("x");

  // チップの列が実際にはみ出しているか(inline で、はみ出していない間は overflow を外すのに使う)
  const rowElementRef = useRef<HTMLDivElement | null>(null);
  const isRowOverflowing = useHorizontalOverflow(rowElementRef);
  const setInlineRowRef = useCallback(
    (node: HTMLDivElement | null) => {
      rowElementRef.current = node;
      rowRef(node);
    },
    [rowRef],
  );

  // チップに名前を出すため、URL から来た条件の項目だけ選択肢を取る(シートを開く前でも)
  const { environmentOptions, markOptions, deckNames, tagOptions } = useRecordListFilterOptions({
    userId,
    enabled: false,
    needEnvironments: filter.env !== "",
    // シーズンは名前を一覧から引かない(recordListSeasonLabel)
    needMarks: filter.mark !== "",
    needDecks: filter.deck !== "",
    needTags: filter.tag !== "",
    deckId,
  });

  const count = countRecordListFilter(filter);

  const chips: ChipItem[] = [];
  if (filter.month) {
    chips.push({ key: "period", label: recordListMonthLabel(filter.month), clear: { month: "" } });
  } else if (filter.year) {
    chips.push({ key: "period", label: recordListYearLabel(filter.year), clear: { year: "" } });
  } else if (filter.env) {
    const env = environmentOptions.find((option) => option.id === filter.env);
    chips.push({
      key: "period",
      label: env ? `『${env.title}』` : recordListEnvironmentFallbackLabel(filter.env),
      clear: { env: "" },
    });
  } else if (filter.season) {
    chips.push({ key: "period", label: recordListSeasonLabel(filter.season), clear: { season: "" } });
  } else if (filter.mark) {
    const mark = markOptions.find((option) => option.id === filter.mark);
    chips.push({
      key: "period",
      label: mark ? `『${mark.marks}』` : recordListMarkFallbackLabel(filter.mark),
      clear: { mark: "" },
    });
  }
  if (filter.reg) {
    chips.push({ key: "reg", label: recordListRegulationLabel(filter.reg), clear: { reg: "" } });
  }
  // 使用デッキは、選んだデッキか、利用中・アーカイブ済みのすべてのデッキのどちらか。× で両方外す
  if (filter.deck) {
    chips.push({ key: "deck", label: deckNames.get(filter.deck) ?? "使用デッキ", clear: { deck: "", decks: "" } });
  } else if (filter.decks) {
    chips.push({ key: "deck", label: recordListDeckStatusLabel(filter.decks), clear: { decks: "" } });
  }
  if (filter.type) {
    chips.push({ key: "type", label: officialEventTypeLabel(filter.type), clear: { type: "" } });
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
  if (filter.stats) {
    chips.push({ key: "stats", label: recordListStatsLabel(filter.stats), clear: { stats: "" } });
  }

  // ボタン・チップ・すべて解除(置き方によらず同じ)
  const rowContent = (
    <ListFilterChipRow
      count={count}
      chips={chips}
      onOpen={onOpen}
      onRemove={(chip) => onChange({ ...filter, ...chips.find((item) => item.key === chip.key)?.clear })}
      onClearAll={() => onChange(EMPTY_RECORD_LIST_FILTER)}
      total={total}
      isTotalStale={isTotalStale}
      // ページの行は下の余白(pb-2)まで含むので、押せる範囲を下へ広げられる。
      // モーダルの中(inline)は行のすぐ下に一覧のカードが来るので広げない
      hitBelow={placement === "page"}
    />
  );

  const sheet = (
    <RecordListFilterSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onClose={onClose}
      userId={userId}
      filter={filter}
      tab={tab}
      onApply={onChange}
      deckId={deckId}
    />
  );

  if (placement === "inline") {
    return (
      <>
        <div
          ref={setInlineRowRef}
          style={scrollEdgeFadeStyle("x", rowEdges, 28)}
          className={`flex items-center gap-2 ${isRowOverflowing ? CHIP_ROW_SCROLL : CHIP_ROW_STILL}`}
        >
          {rowContent}
        </div>
        {sheet}
      </>
    );
  }

  return (
    <>
      <div className={RECORD_LIST_FILTER_BAR_BLEED}>
        {/* 流れの中に残す空き枠。fixed で抜けたバーの高さを埋める(既定の高さは 0。
            バーが fixed になるまではバー自身が流れの中で場所を取るため) */}
        <div
          ref={slotRef}
          aria-hidden
          className={RECORD_LIST_FILTER_BAR_SLOT}
          style={{ height: slotHeight }}
        />
        <div ref={barRef} className={RECORD_LIST_FILTER_BAR_BOX}>
          <div
            ref={rowRef}
            style={scrollEdgeFadeStyle("x", rowEdges, 28)}
            className={`${RECORD_LIST_FILTER_BAR_ROW} ${CHIP_ROW_SCROLL}`}
          >
            {rowContent}
          </div>
        </div>
      </div>

      {sheet}
    </>
  );
}
