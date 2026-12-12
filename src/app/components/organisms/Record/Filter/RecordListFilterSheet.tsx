"use client";

import { ReactNode, useState } from "react";

import { Button, Input, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";

import { LuSearch } from "react-icons/lu";

import { Modal } from "@app/components/atoms/AppModal";
import { useModalDragToClose } from "@app/hooks/useModalDragToClose";

import { useRecordListFilterOptions } from "@app/components/organisms/Record/Filter/useRecordListFilterOptions";

import { navigateAfterModalClose } from "@app/utils/modalHistory";
import { RecordsTab } from "@app/utils/recordListPrefs";
import {
  EMPTY_RECORD_LIST_FILTER,
  OFFICIAL_EVENT_TYPE_OPTIONS,
  RECORD_LIST_KEYWORD_MAX_LENGTH,
  RECORD_LIST_KEYWORD_MAX_WORDS,
  RecordListFilter,
  isValidRecordListKeyword,
  recordListEnvironmentFallbackLabel,
  recordListMonthLabel,
  splitRecordListKeywords,
} from "@app/utils/recordListFilter";
import { currentYearMonth } from "@app/utils/yearMonth";

type PeriodMode = "none" | "month" | "env";

// 選択肢のチップ(種別・タグ・期間の切り替え)。選択中は塗りで示す
function OptionChip({
  selected,
  onPress,
  children,
  isDisabled = false,
}: {
  selected: boolean;
  onPress: () => void;
  children: ReactNode;
  isDisabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={isDisabled}
      onClick={onPress}
      className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-bold active:opacity-70 disabled:opacity-40 ${
        selected ? "bg-primary text-white" : "bg-default-100 text-default-600"
      }`}
    >
      {children}
    </button>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline gap-2">
        <h3 className="text-sm font-bold">{title}</h3>
        {note && <span className="text-tiny text-default-400">{note}</span>}
      </div>
      {children}
    </section>
  );
}

// 素の <select>。統計画面の期間の選択と同じ見た目
function NativeSelect({
  name,
  value,
  onChange,
  children,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <select
        name={name}
        aria-label={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full appearance-none rounded-xl border border-default-200 bg-default-100 px-4 py-2.5 pr-10 text-sm font-bold text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
      >
        {children}
      </select>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-default-400">
        ▼
      </span>
    </div>
  );
}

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
};

/*
 * 記録一覧の絞り込みのシート。
 *
 * 選んでいる間は下書き(draft)だけを変え、「この条件で表示」で一覧に反映する。
 * 選ぶたびに一覧を取り直すと、条件を3つ選ぶ間に3回読み込みが走り、後ろの一覧もがたつくため。
 */
export default function RecordListFilterSheet({
  isOpen,
  onOpenChange,
  onClose,
  userId,
  filter,
  tab,
  onApply,
}: Props) {
  const [draft, setDraft] = useState<RecordListFilter>(filter);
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

  const attachHeader = useModalDragToClose(onClose);

  const { monthOptions, environmentOptions, deckOptions, isDecksLoading, tagOptions } =
    useRecordListFilterOptions({ userId, enabled: isOpen });

  const periodMode: PeriodMode = draft.month ? "month" : draft.env ? "env" : "none";
  const keywordValid = isValidRecordListKeyword(keyword.trim());
  const typeDisabled = tab === "tonamel" || tab === "unofficial";

  const update = (patch: Partial<RecordListFilter>) => setDraft((prev) => ({ ...prev, ...patch }));

  const changePeriodMode = (mode: PeriodMode) => {
    if (mode === "none") update({ month: "", env: "" });
    // 年月は当月、対戦環境はいまの環境(新しい順の先頭)から始める
    if (mode === "month") update({ month: draft.month || currentYearMonth(), env: "" });
    if (mode === "env") update({ month: "", env: draft.env || environmentOptions[0]?.id || "" });
  };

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
    <Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onClose={onClose}
      placement="bottom"
      scrollBehavior="inside"
      hideCloseButton
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader ref={attachHeader} className="flex flex-col gap-1 cursor-grab touch-none">
              <div className="mx-auto mb-1.5 h-1 w-32 rounded-full bg-default-300" />
              <div className="flex items-center justify-between gap-2">
                <span>記録を絞り込む</span>
                <button
                  type="button"
                  onClick={clearDraft}
                  className="shrink-0 rounded-full bg-default-100 px-3 py-1 text-tiny font-bold text-default-600 active:opacity-70"
                >
                  条件をクリア
                </button>
              </div>
            </ModalHeader>

            <ModalBody className="flex flex-col gap-5 pb-4">
              <Section title="キーワード" note="大会名・会場・相手デッキ・対戦のメモ">
                <Input
                  aria-label="キーワード"
                  value={keyword}
                  onValueChange={setKeyword}
                  placeholder="例: サーナイト 幕張"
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
                <div className="flex gap-2">
                  <OptionChip selected={periodMode === "none"} onPress={() => changePeriodMode("none")}>
                    指定なし
                  </OptionChip>
                  <OptionChip selected={periodMode === "month"} onPress={() => changePeriodMode("month")}>
                    年月
                  </OptionChip>
                  <OptionChip
                    selected={periodMode === "env"}
                    onPress={() => changePeriodMode("env")}
                    isDisabled={environmentOptions.length === 0}
                  >
                    対戦環境
                  </OptionChip>
                </div>
                {periodMode === "month" && (
                  <NativeSelect name="年月" value={draft.month} onChange={(month) => update({ month })}>
                    {/* 起点より前の月が URL から来たときも、選択中の値として出す */}
                    {!monthOptions.some((option) => option.value === draft.month) && (
                      <option value={draft.month}>{recordListMonthLabel(draft.month)}</option>
                    )}
                    {monthOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </NativeSelect>
                )}
                {periodMode === "env" && (
                  <NativeSelect name="対戦環境" value={draft.env} onChange={(env) => update({ env })}>
                    {/* 選択肢に無い環境(まだ始まっていない環境など)が URL から来たときも、選択中の値を保つ */}
                    {draft.env && !environmentOptions.some((env) => env.id === draft.env) && (
                      <option value={draft.env}>{recordListEnvironmentFallbackLabel(draft.env)}</option>
                    )}
                    {environmentOptions.map((env) => (
                      <option key={env.id} value={env.id}>
                        『{env.title}』
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Section>

              <Section title="使用デッキ">
                <NativeSelect name="使用デッキ" value={draft.deck} onChange={(deck) => update({ deck })}>
                  <option value="">すべてのデッキ</option>
                  {/* 候補を読み込む前・候補に無いデッキが URL から来たときも、選択中の値を保つ */}
                  {draft.deck && !deckOptions.some((deck) => deck.id === draft.deck) && (
                    <option value={draft.deck}>{isDecksLoading ? "読み込み中…" : "選択中のデッキ"}</option>
                  )}
                  {deckOptions.map((deck) => (
                    <option key={deck.id} value={deck.id}>
                      {deck.name}
                    </option>
                  ))}
                </NativeSelect>
              </Section>

              <Section
                title="公式イベントの種別"
                note={typeDisabled ? "公式イベントの記録だけに効きます" : undefined}
              >
                <div className="flex flex-wrap gap-2">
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
                </div>
              </Section>

              {tagOptions.length > 0 && (
                <Section title="タグ">
                  <div className="flex flex-wrap gap-2">
                    {tagOptions.map((tag) => (
                      <OptionChip
                        key={tag.id}
                        selected={draft.tag === tag.id}
                        onPress={() => update({ tag: draft.tag === tag.id ? "" : tag.id })}
                      >
                        {tag.name}
                      </OptionChip>
                    ))}
                  </div>
                </Section>
              )}
            </ModalBody>

            <ModalFooter className="pt-2">
              <Button
                color="primary"
                radius="full"
                fullWidth
                className="font-bold"
                isDisabled={!keywordValid}
                onPress={apply}
              >
                この条件で表示
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
