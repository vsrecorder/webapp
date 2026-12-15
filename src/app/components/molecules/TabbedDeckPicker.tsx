"use client";

import { useState } from "react";

import DeckPicker from "@app/components/molecules/DeckPicker";
import DeckStatusToggle from "@app/components/molecules/DeckStatusToggle";

import { SelectableDeckOption } from "@app/hooks/useSelectableDecks";

type DeckTab = "inuse" | "archived";

type Props = {
  // 選んでいるデッキの ID。"" は allLabel(デッキで絞らない)
  value: string;
  onChange: (value: string) => void;
  decks: SelectableDeckOption[];
  isLoading: boolean;
  isError?: boolean;
  onRetry?: () => void;
  // デッキで絞らない選択肢の名前(候補の先頭に出す)
  allLabel: string;
};

/*
 * 「利用中/アーカイブ済み」のタブで分けた候補からデッキを選ぶ(月毎の勝率推移・対戦相手のデッキ分析)。
 *
 * 記録一覧の絞り込みと違い、側ごとの「すべてのデッキ」は無い(運営者の判断)。候補の先頭は、両方を
 * 交えた allLabel(「使用したすべてのデッキで集計」)。そのため、タブを切り替えても選んでいるデッキは
 * 変えない(見ている側を変えただけで集計が変わらないように)。欄は別の側のデッキでも名前とスプライトを出す。
 * 開いた直後のタブは、選んでいるデッキの側(無ければ利用中)。
 * 広い画面では候補を重ねて出す(DeckPicker の overlayOnWide)。置き場の Card は lg で overflow-visible にすること。
 */
export default function TabbedDeckPicker({
  value,
  onChange,
  decks,
  isLoading,
  isError,
  onRetry,
  allLabel,
}: Props) {
  const [tabChoice, setTabChoice] = useState<DeckTab | null>(null);

  const selectedDeck = value ? decks.find((deck) => deck.id === value) : undefined;
  const tab: DeckTab = tabChoice ?? (selectedDeck?.archived ? "archived" : "inuse");
  const visibleDecks = decks.filter((deck) => deck.archived === (tab === "archived"));

  return (
    <div className="flex flex-col gap-2">
      <DeckStatusToggle value={tab} onChange={setTabChoice} />
      <DeckPicker
        size="sm"
        value={value}
        items={[{ value: "", label: allLabel }]}
        options={visibleDecks}
        selectedDeck={selectedDeck}
        isLoading={isLoading}
        isError={isError}
        onRetry={onRetry}
        emptyLabel={tab === "archived" ? "アーカイブ済みのデッキはありません" : "利用中のデッキはありません"}
        onChange={onChange}
        // ダッシュボードの段組みで、開くたびにパネルが並び直されないよう広い画面では重ねて出す
        overlayOnWide
      />
    </div>
  );
}
