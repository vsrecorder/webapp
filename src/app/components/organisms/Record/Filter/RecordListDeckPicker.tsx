"use client";

import { useEffect, useId, useRef, useState } from "react";

import { LuCheck } from "react-icons/lu";

import DeckSprites from "@app/components/molecules/DeckSprites";

import { RecordListDeckOption } from "@app/components/organisms/Record/Filter/useRecordListFilterOptions";

// 選択の特別な値。"" はデッキで絞らない(指定なし)、ALL は選んでいる側のすべてのデッキ
export const RECORD_LIST_DECK_ALL = "all";

// スプライトの枠(px)。記録作成のデッキの候補・統計画面のデッキの選択(選択済み)と同じ
const SPRITE_SIZE = 28;

type Props = {
  // 選んでいる値("" / RECORD_LIST_DECK_ALL / デッキの ID)
  value: string;
  // 「その側のすべてのデッキ」の名前
  allLabel: string;
  // いまのタブの側のデッキ
  options: RecordListDeckOption[];
  isLoading: boolean;
  onChange: (value: string) => void;
};

/*
 * 記録一覧の絞り込みの使用デッキの選択。候補にもスプライトを出すため、素の <select> ではなく
 * 押すと候補の一覧がその場(欄の真下)に開く作りにしている。
 *
 * 一覧を浮かせて重ねる作り(react-select・HeroUI の Select)にしないのは、シート(スクロールするモーダル)の
 * 中だから。浮かせたメニューは、シートの本文のスクロールで閉じたり位置がずれたりする(iOS で顕著。
 * HeroUI のポップオーバーはスクロールで閉じる)。その場に開けば、本文と一緒にスクロールするだけで済む。
 * 一覧の中のスクロールは端で止めない(overscroll-behavior を付けない)。止めると、一覧の上を掴んでいる間は
 * シートの本文を送れなくなる。
 */
export default function RecordListDeckPicker({ value, allLabel, options, isLoading, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  const selectedDeck = options.find((deck) => deck.id === value);
  const label =
    value === ""
      ? "指定なし"
      : value === RECORD_LIST_DECK_ALL
        ? allLabel
        : (selectedDeck?.name ?? (isLoading ? "読み込み中…" : "選択中のデッキ"));

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  /*
   * 開いた一覧が本文の下にはみ出していたら、見える位置までスクロールする。開いたときに1回だけ。
   * ref のコールバックで行うと、描画のたびに関数が作り直されて毎回呼ばれ、一覧を開いている間は
   * シートの本文を端まで送れなくなる(本文は端に着くと再描画する。useScrollEdges)。
   */
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) listRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [open]);

  const rowClass = (selected: boolean) =>
    `flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm font-bold active:opacity-70 ${
      selected ? "bg-default-100 text-primary" : "text-default-700"
    }`;

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        // 読み上げで選んでいる値も伝わるよう、名前に値を入れる
        aria-label={`使用デッキ: ${label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex h-11 w-full items-center gap-2 rounded-xl border border-default-200 bg-default-100 pl-4 pr-10 text-left text-sm font-bold text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
      >
        {selectedDeck && <DeckSprites sprites={selectedDeck.sprites} size={SPRITE_SIZE} className="-ml-1" />}
        <span className="truncate">{label}</span>
        <span
          className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-default-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        >
          ▼
        </span>
      </button>

      {open && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="使用デッキの候補"
          className="max-h-72 overflow-y-auto rounded-xl border border-default-200 bg-content1 p-1"
        >
          {[
            { value: "", label: "指定なし" },
            { value: RECORD_LIST_DECK_ALL, label: allLabel },
          ].map((item) => (
            <button
              key={item.value || "none"}
              type="button"
              role="option"
              aria-selected={value === item.value}
              onClick={() => choose(item.value)}
              className={rowClass(value === item.value)}
            >
              <span className="flex-1 truncate">{item.label}</span>
              {value === item.value && <LuCheck className="shrink-0" />}
            </button>
          ))}

          {/* 候補の読み込み中 */}
          {isLoading && options.length === 0 && (
            <div className="px-3 py-2 text-sm text-default-400">読み込み中…</div>
          )}

          {options.map((deck) => (
            <button
              key={deck.id}
              type="button"
              role="option"
              aria-selected={value === deck.id}
              onClick={() => choose(deck.id)}
              className={rowClass(value === deck.id)}
            >
              <DeckSprites sprites={deck.sprites} size={SPRITE_SIZE} loading="lazy" />
              <span className="flex-1 truncate">{deck.name}</span>
              {value === deck.id && <LuCheck className="shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
