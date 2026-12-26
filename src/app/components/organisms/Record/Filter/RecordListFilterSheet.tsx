"use client";

import { useState } from "react";

import { Input } from "@heroui/react";

import { LuSearch } from "react-icons/lu";

import DeckStatusToggle from "@app/components/molecules/DeckStatusToggle";

import DeckPicker from "@app/components/molecules/DeckPicker";
import { OptionChip, OptionChipGroup, Section } from "@app/components/molecules/ListFilter/ListFilterParts";
import ListFilterPeriodField from "@app/components/molecules/ListFilter/ListFilterPeriodField";
import ListFilterSheetFrame from "@app/components/molecules/ListFilter/ListFilterSheetFrame";
import { useRecordListFilterOptions } from "@app/components/organisms/Record/Filter/useRecordListFilterOptions";

import { navigateAfterModalClose } from "@app/utils/modalHistory";
import { RecordsTab } from "@app/utils/recordListPrefs";
import {
  EMPTY_RECORD_LIST_FILTER,
  OFFICIAL_EVENT_TYPE_OPTIONS,
  RECORD_LIST_REGULATION_OPTIONS,
  RECORD_LIST_STATS_OPTIONS,
  RECORD_LIST_KEYWORD_MAX_LENGTH,
  RECORD_LIST_KEYWORD_MAX_WORDS,
  RECORD_LIST_TAG_MAX_COUNT,
  RecordListDeckStatus,
  RecordListFilter,
  isValidRecordListKeyword,
  joinRecordListTagIds,
  recordListTagIds,
  splitRecordListKeywords,
} from "@app/utils/recordListFilter";

type DeckTab = RecordListDeckStatus;

// 使用デッキの選択の特別な値。"" はデッキで絞らない(指定なし)、ALL は選んでいる側のすべてのデッキ
const RECORD_LIST_DECK_ALL = "all";

// 側を選んで「すべて」のときの選択肢の名前
const DECK_ALL_LABEL: Record<DeckTab, string> = {
  inuse: "利用中のすべてのデッキ",
  archived: "アーカイブ済みのすべてのデッキ",
};

type Props = {
  isOpen: boolean;
  onOpenChange: () => void;
  onClose: () => void;
  userId: string;
  // いま効いている条件。開くたびにこれを下書きの初期値にする
  filter: RecordListFilter;
  // 表示中のタブ。Tonamel・自由形式では公式イベントの種別が効かないので、その旨を添える
  tab: RecordsTab;
  onApply: (filter: RecordListFilter) => void;
  // デッキが決まっている一覧(デッキの記録一覧モーダル)なら、そのデッキの ID。使用デッキの項目は出さない
  deckId?: string;
};

/*
 * 記録一覧の絞り込みのシート。
 *
 * 選んでいる間は下書き(draft)だけを変え、「この条件で表示」で一覧に反映する。
 * 選ぶたびに一覧を取り直すと、条件を3つ選ぶ間に3回読み込みが走り、後ろの一覧もがたつくため。
 *
 * 選択肢のチップ(期間の選び方・レギュレーション・種別・タグ・戦績の集計)は中央に寄せて並べる(OptionChipGroup)。
 * 見出しと説明文は左のまま。
 */
export default function RecordListFilterSheet({
  isOpen,
  onOpenChange,
  onClose,
  userId,
  filter,
  tab,
  onApply,
  deckId,
}: Props) {
  const [draft, setDraft] = useState<RecordListFilter>(filter);
  // キーワードは入力中の文字列をそのまま持つ(下書きに入れるときに空白を詰める)
  const [keyword, setKeyword] = useState(filter.q);
  // 使用デッキのタブ。null は「条件から決める」(開いた直後はこれ)
  const [deckTabChoice, setDeckTabChoice] = useState<DeckTab | null>(null);

  // 開くたびに、いま効いている条件から下書きを作り直す(閉じる前の未適用の選択は残さない)。
  // effect で整えると前回の下書きでの描画が一度挟まるので、開閉を控えて描画中に整える
  const [prevOpen, setPrevOpen] = useState(false);
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setDraft(filter);
      setKeyword(filter.q);
      setDeckTabChoice(null);
    }
  }

  // 期間の選択肢(periodOptions)は期間の欄へそのまま渡す
  const { deckOptions, isDecksLoading, isDecksError, retryDecks, tagOptions, ...periodOptions } =
    useRecordListFilterOptions({ userId, enabled: isOpen, deckId });

  const keywordValid = isValidRecordListKeyword(keyword.trim());
  const typeDisabled = tab === "tonamel" || tab === "unofficial";
  const draftTagIds = recordListTagIds(draft);

  /*
   * 使用デッキは、利用中・アーカイブ済みのタブで分けた候補から選ぶ(既定は利用中)。
   * 選択欄の先頭は「指定なし」(デッキで絞らない)、次が「(その側の)すべてのデッキ」、その下に個々のデッキ。
   * 両方を交えた「すべてのデッキ」は無い。タブを切り替えると、デッキの条件は切り替えた先の「すべて」にする
   * (指定なしのときは指定なしのまま)。
   * 開いた直後のタブは条件から決める。デッキを選んでいれば、そのデッキのいまの側を出す(URL の decks より
   * 優先する。絞り込んだあとでデッキをアーカイブすると、URL の側は古いままになるため)。デッキを選んで
   * いなければ URL の側(decks)、それも無ければ利用中
   */
  const selectedDeck = deckOptions.find((deck) => deck.id === draft.deck);
  const deckTab: DeckTab =
    deckTabChoice ??
    (selectedDeck ? (selectedDeck.archived ? "archived" : "inuse") : (draft.decks as DeckTab) || "inuse");
  const visibleDeckOptions = deckOptions.filter((deck) => deck.archived === (deckTab === "archived"));
  const deckSelectValue = draft.deck || (draft.decks ? RECORD_LIST_DECK_ALL : "");
  const changeDeckTab = (tab: DeckTab) => {
    setDeckTabChoice(tab);
    if (tab !== deckTab && (draft.deck || draft.decks)) update({ decks: tab, deck: "" });
  };
  const changeDeck = (value: string) => {
    if (value === "") update({ decks: "", deck: "" });
    else if (value === RECORD_LIST_DECK_ALL) update({ decks: deckTab, deck: "" });
    else update({ decks: deckTab, deck: value });
  };

  const tagLimitReached = draftTagIds.length >= RECORD_LIST_TAG_MAX_COUNT;

  // タグは押すたびに足す・外す(選んだ順に並べる)
  const toggleTag = (tagId: string) => {
    const next = draftTagIds.includes(tagId)
      ? draftTagIds.filter((id) => id !== tagId)
      : [...draftTagIds, tagId];
    update({ tag: joinRecordListTagIds(next) });
  };

  const update = (patch: Partial<RecordListFilter>) => setDraft((prev) => ({ ...prev, ...patch }));

  const apply = () => {
    if (!keywordValid) return;
    const next = { ...draft, q: splitRecordListKeywords(keyword).join(" ") };
    /*
     * 先に閉じ、閉じたことによる履歴の巻き戻しが着地してから条件を反映する(URL を書き換える)。
     *
     * シートを開くと、ブラウザバックで閉じられるように同じ URL の履歴が1つ積まれる
     * (useCloseModalOnBack)。開いたまま URL を書き換えると、その積んだ履歴の目印が消えて
     * 閉じても巻き戻されず、適用のたびに履歴が1つ増える。「戻る」で URL だけが前の条件に戻り、
     * 一覧は新しい条件のまま残っていた(手元で確認)。
     */
    onClose();
    navigateAfterModalClose(() => onApply(next));
  };

  const clearDraft = () => {
    setDraft(EMPTY_RECORD_LIST_FILTER);
    setKeyword("");
  };

  return (
    <ListFilterSheetFrame
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onClose={onClose}
      title="記録を絞り込む"
      onClear={clearDraft}
      onApply={apply}
      isApplyDisabled={!keywordValid}
    >
      <Section
        title="キーワード"
        note={
          // 2行に折れるときに「メ/モ」と語の途中で切れないよう、区切りの「・」の後でだけ折る
          <span className="break-keep">
            大会名・<wbr />
            会場・<wbr />
            相手のデッキ・<wbr />
            ポケモン・<wbr />
            対戦のメモ
          </span>
        }
      >
        <Input
          aria-label="キーワード"
          value={keyword}
          onValueChange={setKeyword}
          maxLength={RECORD_LIST_KEYWORD_MAX_LENGTH}
          startContent={<LuSearch className="text-default-400" />}
          isClearable
          onClear={() => setKeyword("")}
          enterKeyHint="search"
          onKeyDown={(e) => {
            // 日本語入力の変換を確定する Enter では適用しない。Safari は確定の Enter で
            // isComposing が立たないことがあるので keyCode 229 も見る(TagSelector と同じ)
            if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229) apply();
          }}
          isInvalid={!keywordValid}
          errorMessage={`語は${RECORD_LIST_KEYWORD_MAX_WORDS}つまでです`}
          description="空白で区切ると、すべての語を含む記録に絞ります"
        />
      </Section>

      <Section title="期間">
        {/* 期間はどれか1つだけ。選ぶと、ほかの選び方の値は外れる */}
        <ListFilterPeriodField value={draft} onChange={update} options={periodOptions} />
      </Section>

      <Section title="レギュレーション">
        <OptionChipGroup>
          {RECORD_LIST_REGULATION_OPTIONS.map((option) => (
            <OptionChip
              key={option.value}
              selected={draft.reg === option.value}
              // もう一度押すと外す
              onPress={() => update({ reg: draft.reg === option.value ? "" : option.value })}
            >
              {option.label}
            </OptionChip>
          ))}
        </OptionChipGroup>
      </Section>

      {!deckId && (
        <Section title="使用デッキ">
          {/* 横幅いっぱいに出す(左右を等分する) */}
          <DeckStatusToggle value={deckTab} onChange={changeDeckTab} />
          <DeckPicker
            value={deckSelectValue}
            items={[
              { value: "", label: "指定なし" },
              { value: RECORD_LIST_DECK_ALL, label: DECK_ALL_LABEL[deckTab] },
            ]}
            options={visibleDeckOptions}
            selectedDeck={selectedDeck}
            isLoading={isDecksLoading}
            isError={isDecksError}
            onRetry={retryDecks}
            emptyLabel={deckTab === "archived" ? "アーカイブ済みのデッキはありません" : "利用中のデッキはありません"}
            onChange={changeDeck}
          />
        </Section>
      )}

      <Section
        title="公式イベントの種別"
        note={typeDisabled ? "公式イベントの記録だけに効きます" : undefined}
      >
        <OptionChipGroup>
          {OFFICIAL_EVENT_TYPE_OPTIONS.map((option) => (
            <OptionChip
              key={option.value}
              selected={draft.type === option.value}
              // もう一度押すと外す
              onPress={() => update({ type: draft.type === option.value ? "" : option.value })}
            >
              {option.label}
            </OptionChip>
          ))}
        </OptionChipGroup>
      </Section>

      {tagOptions.length > 0 && (
        <Section title="タグ" note={`${RECORD_LIST_TAG_MAX_COUNT}個まで`}>
          <OptionChipGroup>
            {tagOptions.map((tag) => {
              const selected = draftTagIds.includes(tag.id);
              return (
                <OptionChip
                  key={tag.id}
                  selected={selected}
                  onPress={() => toggleTag(tag.id)}
                  isDisabled={!selected && tagLimitReached}
                >
                  {tag.name}
                </OptionChip>
              );
            })}
          </OptionChipGroup>
          {/* 選んだ数で出し入れするとシートの高さが変わるので、常に出す */}
          <p className="text-tiny text-default-400">
            複数選ぶと、順位のタグはいずれか、それ以外のタグはすべてが付いた記録に絞ります
          </p>
        </Section>
      )}

      <Section title="戦績の集計">
        <OptionChipGroup>
          {RECORD_LIST_STATS_OPTIONS.map((option) => (
            <OptionChip
              key={option.value}
              selected={draft.stats === option.value}
              // もう一度押すと外す
              onPress={() => update({ stats: draft.stats === option.value ? "" : option.value })}
            >
              {option.label}
            </OptionChip>
          ))}
        </OptionChipGroup>
        <p className="text-tiny text-default-400">
          記録ごと集計から外した記録が「集計対象外」です。一部の対戦だけ外した記録は「集計対象」に入ります
        </p>
      </Section>
    </ListFilterSheetFrame>
  );
}
