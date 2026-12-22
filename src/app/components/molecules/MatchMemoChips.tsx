"use client";

import { RefObject } from "react";
import { LuCheck, LuPlus } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";

import MatchMemoHint from "@app/components/molecules/MatchMemoHint";
import {
  MATCH_MEMO_CHIPS,
  MatchMemoChip,
  addCauseWord,
  ensureTemplateLine,
  hasCauseWord,
  removeCauseWord,
} from "@app/utils/matchMemoTemplate";

type Props = {
  memo: string;
  onMemoChange: (memo: string) => void;
  // 「相手の動き」「次に試すこと」を押したとき、続きを書けるようにカーソルを置く先
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  // 計測用(どの画面のメモ欄か)
  place: "create" | "update" | "quick";
  isDisabled?: boolean;
};

/*
 * 対戦メモの下に並べる定型の語のボタン(utils/matchMemoTemplate.ts)と、メモの良さ・AI 連携の案内(MatchMemoHint)。
 * 原因の語は押すたびに付け外しし、入っているあいだは選択中の見た目にする。
 * 「相手の動き」「次に試すこと」は「相手の動き：」「次に試すこと：」の行を用意してカーソルを置く
 * (キーボードが出るのはこの2つだけ)。
 */
export default function MatchMemoChips({ memo, onMemoChange, textareaRef, place, isDisabled = false }: Props) {
  function focusAt(cursor: number) {
    // 値の反映(再描画)を待ってからカーソルを置く
    requestAnimationFrame(() => {
      const el = textareaRef?.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(cursor, cursor);
    });
  }

  function handlePress(chip: MatchMemoChip) {
    if (chip.kind === "line") {
      const { memo: next, cursor } = ensureTemplateLine(memo, chip.word);
      if (next !== memo) onMemoChange(next);
      focusAt(cursor);
      sendGAEvent("event", "match_memo_chip_click", { chip: chip.word, action: "line", place });
      return;
    }

    const selected = hasCauseWord(memo, chip.word);
    onMemoChange(selected ? removeCauseWord(memo, chip.word) : addCauseWord(memo, chip.word));
    sendGAEvent("event", "match_memo_chip_click", {
      chip: chip.word,
      action: selected ? "remove" : "add",
      place,
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="メモに入れる語">
        {MATCH_MEMO_CHIPS.map((chip) => {
          const selected = chip.kind === "cause" && hasCauseWord(memo, chip.word);
          const tone = selected
            ? "border-primary bg-primary/10 text-primary"
            : "border-default-300 bg-default-50 text-default-600";
          return (
            <button
              key={chip.word}
              type="button"
              disabled={isDisabled}
              aria-pressed={chip.kind === "cause" ? selected : undefined}
              onClick={() => handlePress(chip)}
              className={`flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-bold transition-colors disabled:opacity-50 ${tone}`}
            >
              {selected ? <LuCheck className="h-3.5 w-3.5" /> : <LuPlus className="h-3.5 w-3.5" />}
              {chip.label}
            </button>
          );
        })}
      </div>
      <MatchMemoHint />
    </div>
  );
}
