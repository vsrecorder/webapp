"use client";

import { useState } from "react";

import { Input } from "@heroui/react";

import { LuSearch } from "react-icons/lu";

import { OptionChip, OptionChipGroup, Section } from "@app/components/molecules/ListFilter/ListFilterParts";
import ListFilterPeriodField from "@app/components/molecules/ListFilter/ListFilterPeriodField";
import ListFilterSheetFrame from "@app/components/molecules/ListFilter/ListFilterSheetFrame";
import { useDeckListFilterOptions } from "@app/components/organisms/Deck/Filter/useDeckListFilterOptions";

import { DECK_LIST_USAGE_OPTIONS, DeckListFilter, EMPTY_DECK_LIST_FILTER } from "@app/utils/deckListFilter";
import { navigateAfterModalClose } from "@app/utils/modalHistory";
import {
  EMPTY_LIST_FILTER_PERIOD,
  ListFilterPeriod,
  RECORD_LIST_KEYWORD_MAX_LENGTH,
  RECORD_LIST_KEYWORD_MAX_WORDS,
  RECORD_LIST_TAG_MAX_COUNT,
  hasListFilterPeriod,
  isValidRecordListKeyword,
  joinRecordListTagIds,
  recordListTagIds,
  splitRecordListKeywords,
} from "@app/utils/recordListFilter";

type Props = {
  isOpen: boolean;
  onOpenChange: () => void;
  onClose: () => void;
  userId: string;
  // いま効いている条件。開くたびにこれを下書きの初期値にする
  filter: DeckListFilter;
  onApply: (filter: DeckListFilter) => void;
};

/*
 * デッキ一覧の絞り込みのシート(記録一覧の RecordListFilterSheet と同じ作り)。
 *
 * 選んでいる間は下書き(draft)だけを変え、「この条件で表示」で一覧に反映する。
 * 選ぶたびに一覧を取り直すと、条件を3つ選ぶ間に3回読み込みが走り、後ろの一覧もがたつくため。
 * 条件は利用中・アーカイブ済みの両方の一覧に共通で効く。
 *
 * 選択肢のチップ(記録での使用・期間の選び方・タグ)は中央に寄せて並べる(OptionChipGroup。記録一覧のシートと同じ)。
 * 見出しと説明文は左のまま。
 */
export default function DeckListFilterSheet({ isOpen, onOpenChange, onClose, userId, filter, onApply }: Props) {
  const [draft, setDraft] = useState<DeckListFilter>(filter);
  // キーワードは入力中の文字列をそのまま持つ(下書きに入れるときに空白を詰める)
  const [keyword, setKeyword] = useState(filter.q);

  // 開くたびに、いま効いている条件から下書きを作り直す(閉じる前の未適用の選択は残さない)。
  // effect で整えると前回の下書きでの描画が一度挟まるので、開閉を控えて描画中に整える
  const [prevOpen, setPrevOpen] = useState(false);
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setDraft(filter);
      setKeyword(filter.q);
    }
  }

  // 期間の選択肢(periodOptions)は期間の欄へそのまま渡す
  const { tagOptions, ...periodOptions } = useDeckListFilterOptions({ userId, enabled: isOpen });

  const keywordValid = isValidRecordListKeyword(keyword.trim());
  const draftTagIds = recordListTagIds(draft);
  const tagLimitReached = draftTagIds.length >= RECORD_LIST_TAG_MAX_COUNT;

  const update = (patch: Partial<DeckListFilter>) => setDraft((prev) => ({ ...prev, ...patch }));

  /*
   * 記録での使用と期間は1つの条件(期間は「いつの記録で」を表す)。
   *   - 使用を外すと、期間も外す(期間だけでは何も絞れない)
   *   - 使用を選ばずに期間を選んだら「使ったデッキ」にする(期間を選ぶ人は、その期間に使ったデッキを見たい)
   */
  const changeUsage = (value: string) => {
    if (draft.usage === value) update({ usage: "", ...EMPTY_LIST_FILTER_PERIOD });
    else update({ usage: value });
  };
  const changePeriod = (period: ListFilterPeriod) => {
    update({ ...period, usage: draft.usage || (hasListFilterPeriod(period) ? "used" : "") });
  };

  // タグは押すたびに足す・外す(選んだ順に並べる)
  const toggleTag = (tagId: string) => {
    const next = draftTagIds.includes(tagId)
      ? draftTagIds.filter((id) => id !== tagId)
      : [...draftTagIds, tagId];
    update({ tag: joinRecordListTagIds(next) });
  };

  const apply = () => {
    if (!keywordValid) return;
    const next = { ...draft, q: splitRecordListKeywords(keyword).join(" ") };
    /*
     * 先に閉じ、閉じたことによる履歴の巻き戻しが着地してから条件を反映する(URL を書き換える)。
     * 開いたまま URL を書き換えると、ブラウザバックで閉じるために積んだ履歴の目印が消えて、
     * 適用のたびに履歴が1つ増える(記録一覧のシートと同じ。理由は RecordListFilterSheet)。
     */
    onClose();
    navigateAfterModalClose(() => onApply(next));
  };

  const clearDraft = () => {
    setDraft(EMPTY_DECK_LIST_FILTER);
    setKeyword("");
  };

  return (
    <ListFilterSheetFrame
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onClose={onClose}
      title="デッキを絞り込む"
      onClear={clearDraft}
      onApply={apply}
      isApplyDisabled={!keywordValid}
    >
      <Section
        title="キーワード"
        note={
          // 2行に折れるときに語の途中で切れないよう、区切りの「・」の後でだけ折る
          <span className="break-keep">
            デッキ名・<wbr />
            ポケモン・<wbr />
            メモ・<wbr />
            デッキコード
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
          description="空白で区切ると、すべての語を含むデッキに絞ります"
        />
      </Section>

      <Section title="記録での使用">
        <OptionChipGroup>
          {DECK_LIST_USAGE_OPTIONS.map((option) => (
            <OptionChip
              key={option.value}
              selected={draft.usage === option.value}
              // もう一度押すと外す(期間も一緒に外れる)
              onPress={() => changeUsage(option.value)}
            >
              {option.label}
            </OptionChip>
          ))}
        </OptionChipGroup>
        <p className="text-tiny text-default-400">記録の使用デッキに選んだことがあるかで絞ります</p>
      </Section>

      <Section title="記録の期間" note="この期間の記録だけで判定します">
        {/* 期間はどれか1つだけ。選ぶと、ほかの選び方の値は外れる */}
        <ListFilterPeriodField value={draft} onChange={changePeriod} options={periodOptions} />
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
            複数選ぶと、ACE SPEC のタグはいずれか、それ以外のタグはすべてが付いたデッキに絞ります
          </p>
        </Section>
      )}
    </ListFilterSheetFrame>
  );
}
