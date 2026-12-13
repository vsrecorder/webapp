"use client";

import { ReactNode, useState } from "react";

import { Button, Input, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";

import { LuSearch } from "react-icons/lu";

import { Modal } from "@app/components/atoms/AppModal";
import DeckStatusToggle from "@app/components/molecules/DeckStatusToggle";
import { useModalDragToClose } from "@app/hooks/useModalDragToClose";
import { scrollEdgeFadeStyle, useScrollEdges } from "@app/hooks/useScrollEdges";

import DeckPicker from "@app/components/molecules/DeckPicker";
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
  recordListEnvironmentFallbackLabel,
  recordListMonthLabel,
  recordListMarkFallbackLabel,
  recordListSeasonLabel,
  recordListYearLabel,
  splitRecordListKeywords,
} from "@app/utils/recordListFilter";
import { currentYearMonth } from "@app/utils/yearMonth";

type DeckTab = RecordListDeckStatus;

// 使用デッキの選択の特別な値。"" はデッキで絞らない(指定なし)、ALL は選んでいる側のすべてのデッキ
const RECORD_LIST_DECK_ALL = "all";

// 側を選んで「すべて」のときの選択肢の名前
const DECK_ALL_LABEL: Record<DeckTab, string> = {
  inuse: "利用中のすべてのデッキ",
  archived: "アーカイブ済みのすべてのデッキ",
};

type PeriodMode = "none" | "year" | "month" | "env" | "season" | "mark";

// 期間の選び方のうち、指定する5つ(どれか1つだけ効く)。mark はレギュレーションマーク
const EMPTY_PERIOD = { month: "", year: "", env: "", season: "", mark: "" } as const;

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

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      {/* 見出しは縮めない。補足が長いと見出しが押されて「キーワー/ド」のように折れるため、
          折り返すのは補足だけにする(狭い画面で補足が2行になっても見出しは1行のまま) */}
      <div className="flex items-baseline gap-2">
        <h3 className="shrink-0 text-sm font-bold">{title}</h3>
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
  isDisabled = false,
  children,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  isDisabled?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`relative ${isDisabled ? "opacity-50" : ""}`}>
      <select
        name={name}
        aria-label={name}
        value={value}
        disabled={isDisabled}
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
  // デッキが決まっている一覧(デッキの記録一覧モーダル)なら、そのデッキの ID。使用デッキの項目は出さない
  deckId?: string;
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

  const attachHeader = useModalDragToClose(onClose);

  // 本文はシートの高さに収まらないとスクロールする。先がある側の端をフェードさせ、
  // 下に続きがあるときはボタンの上に影を付けて、まだ項目があることを見せる
  const [bodyRef, bodyEdges] = useScrollEdges<HTMLDivElement>("y");

  const {
    monthOptions,
    yearOptions,
    environmentOptions,
    seasonOptions,
    currentSeason,
    markOptions,
    currentMark,
    deckOptions,
    isDecksLoading,
    isDecksError,
    retryDecks,
    tagOptions,
  } = useRecordListFilterOptions({ userId, enabled: isOpen, deckId });

  const periodMode: PeriodMode = draft.month
    ? "month"
    : draft.year
      ? "year"
      : draft.env
      ? "env"
      : draft.season
        ? "season"
        : draft.mark
          ? "mark"
          : "none";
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

  // 期間はどれか1つだけ。切り替えるとほかの選び方の値は外す
  const changePeriodMode = (mode: PeriodMode) => {
    if (mode === "none") update(EMPTY_PERIOD);
    // 年月は当月、対戦環境・シーズン・レギュレーションはいまのもの(取れなければ新しい順の先頭)から始める
    if (mode === "year") update({ ...EMPTY_PERIOD, year: draft.year || currentYearMonth().slice(0, 4) });
    if (mode === "month") update({ ...EMPTY_PERIOD, month: draft.month || currentYearMonth() });
    if (mode === "env") update({ ...EMPTY_PERIOD, env: draft.env || environmentOptions[0]?.id || "" });
    if (mode === "season") {
      update({ ...EMPTY_PERIOD, season: draft.season || currentSeason || seasonOptions[0]?.value || "" });
    }
    if (mode === "mark") {
      update({ ...EMPTY_PERIOD, mark: draft.mark || currentMark || markOptions[0]?.id || "" });
    }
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
      /*
       * 高さは中身によらず固定する(画面の高さから上の余白を引いた高さ。大きな画面では 52rem まで)。
       * 中身で決めると、期間の欄の出し入れや、タグの選択肢が後から届いたときにシートの高さが変わる。
       * スマホでは中身がこの高さを超えるので、固定しても空白はほぼ出ない。
       */
      className="h-[min(calc(100%_-_8rem),52rem)]"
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

            <ModalBody ref={bodyRef} style={scrollEdgeFadeStyle("y", bodyEdges, 40)} className="flex flex-col gap-5 pb-4">
              <Section
                title="キーワード"
                note={
                  // 2行に折れるときに「メ/モ」と語の途中で切れないよう、区切りの「・」の後でだけ折る
                  <span className="break-keep">
                    大会名・<wbr />
                    会場・<wbr />
                    相手のデッキ・<wbr />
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
                {/* 6つは狭い画面の1行に収まらないので折り返す(行の数は選択によらず同じ) */}
                <div className="flex flex-wrap gap-2">
                  <OptionChip selected={periodMode === "none"} onPress={() => changePeriodMode("none")}>
                    指定なし
                  </OptionChip>
                  <OptionChip selected={periodMode === "month"} onPress={() => changePeriodMode("month")}>
                    月別
                  </OptionChip>
                  <OptionChip selected={periodMode === "year"} onPress={() => changePeriodMode("year")}>
                    年別
                  </OptionChip>
                  <OptionChip
                    selected={periodMode === "env"}
                    onPress={() => changePeriodMode("env")}
                    isDisabled={environmentOptions.length === 0}
                  >
                    対戦環境
                  </OptionChip>
                  <OptionChip
                    selected={periodMode === "season"}
                    onPress={() => changePeriodMode("season")}
                    isDisabled={seasonOptions.length === 0}
                  >
                    シーズン
                  </OptionChip>
                  <OptionChip
                    selected={periodMode === "mark"}
                    onPress={() => changePeriodMode("mark")}
                    isDisabled={markOptions.length === 0}
                  >
                    レギュレーションマーク
                  </OptionChip>
                </div>
                {/* 「指定なし」でも欄は出したままにする(切り替えでシートの高さと下の項目の位置が変わらないように) */}
                {periodMode === "none" && (
                  <NativeSelect name="期間" value="" onChange={() => {}} isDisabled>
                    <option value="">すべての期間</option>
                  </NativeSelect>
                )}
                {periodMode === "year" && (
                  <NativeSelect name="年" value={draft.year} onChange={(year) => update({ year })}>
                    {/* 起点より前の年が URL から来たときも、選択中の値として出す */}
                    {!yearOptions.includes(draft.year) && (
                      <option value={draft.year}>{recordListYearLabel(draft.year)}</option>
                    )}
                    {yearOptions.map((year) => (
                      <option key={year} value={year}>
                        {recordListYearLabel(year)}
                      </option>
                    ))}
                  </NativeSelect>
                )}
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
                {periodMode === "season" && (
                  <NativeSelect name="シーズン" value={draft.season} onChange={(season) => update({ season })}>
                    {/* 選択肢に無いシーズンが URL から来たときも、選択中の値を保つ */}
                    {!seasonOptions.some((option) => option.value === draft.season) && (
                      <option value={draft.season}>{recordListSeasonLabel(draft.season)}</option>
                    )}
                    {seasonOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </NativeSelect>
                )}
                {periodMode === "mark" && (
                  <NativeSelect name="レギュレーションマーク" value={draft.mark} onChange={(mark) => update({ mark })}>
                    {/* 選択肢に無いレギュレーションマークが URL から来たときも、選択中の値を保つ */}
                    {!markOptions.some((mark) => mark.id === draft.mark) && (
                      <option value={draft.mark}>{recordListMarkFallbackLabel(draft.mark)}</option>
                    )}
                    {markOptions.map((mark) => (
                      <option key={mark.id} value={mark.id}>
                        『{mark.marks}』
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Section>

              <Section title="レギュレーション">
                <div className="flex flex-wrap gap-2">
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
                </div>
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
                <Section title="タグ" note={`${RECORD_LIST_TAG_MAX_COUNT}個まで`}>
                  <div className="flex flex-wrap gap-2">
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
                  </div>
                  {/* 選んだ数で出し入れするとシートの高さが変わるので、常に出す */}
                  <p className="text-tiny text-default-400">
                    複数選ぶと、順位のタグはいずれか、それ以外のタグはすべてが付いた記録に絞ります
                  </p>
                </Section>
              )}

              <Section title="戦績の集計">
                <div className="flex flex-wrap gap-2">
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
                </div>
                <p className="text-tiny text-default-400">
                  記録ごと集計から外した記録が「集計対象外」です。一部の対戦だけ外した記録は「集計対象」に入ります
                </p>
              </Section>
            </ModalBody>

            <ModalFooter
              className={`pt-2 transition-shadow ${
                bodyEdges.end ? "shadow-[0_-10px_12px_-10px_rgba(0,0,0,0.18)]" : ""
              }`}
            >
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
