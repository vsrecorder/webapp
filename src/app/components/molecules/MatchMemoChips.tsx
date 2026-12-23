"use client";

import { RefObject } from "react";
import { LuPlus } from "react-icons/lu";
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
  // 「自分の動き」「相手の動き」「次に試すこと」を押したとき、続きを書けるようにカーソルを置く先
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  // 計測用(どの画面のメモ欄か)
  place: "create" | "update" | "quick";
  /*
   * ボタンの並びにだけ足すクラス。メモ欄が二重の枠の中にあって狭い画面(かんたん記録)で、
   * 負の余白で枠の内側の余白まで広げ、2行に収めるために使う。案内の箱には付けない
   */
  chipsClassName?: string;
  isDisabled?: boolean;
};

/*
 * 対戦メモの下に並べる定型の語のボタン(utils/matchMemoTemplate.ts)と、メモの良さ・AI 連携の案内(MatchMemoHint)。
 * 原因の語は押すたびに付け外しし、入っているあいだは選択中の見た目にする。
 * 「自分の動き」「相手の動き」「次に試すこと」は、それぞれ「自分の動き：」などの行を用意してカーソルを置く
 * (キーボードが出るのはこの3つだけ)。
 */
export default function MatchMemoChips({
  memo,
  onMemoChange,
  textareaRef,
  place,
  isDisabled = false,
  chipsClassName = "",
}: Props) {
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
      {/*
        原因の語(5つ)の行と、行の型(3つ)の行の2行に分ける(12/22、運営者の依頼で2行に収めた)。
        入っている原因の語は塗りつぶしで示し、印(✓)は付けない。印を付けると選ぶたびに行が広がり、
        2行に収まらなくなるため。モーダルでは 320px の端末まで2行に収まる。それより狭いときは
        それぞれの行の中で折り返す。

        縦は詰めない。見た目は 32px、押せる範囲は疑似要素で枠の外へ上下 6px ずつ広げて 44px にする
        (指で押す領域の下限。疑似要素は枠線の内側から測るので、1px の枠線のぶん 7px 広げる)。
        行の間(と折り返したときの間)を 12px あけ、上下の行の押せる範囲が重ならないようにしている
      */}
      <div
        className={`flex flex-col items-center gap-3 ${chipsClassName}`}
        role="group"
        aria-label="メモに入れる語"
      >
        {(["cause", "line"] as const).map((kind) => (
          <div key={kind} className="flex flex-wrap justify-center gap-x-1 gap-y-3">
            {MATCH_MEMO_CHIPS.filter((chip) => chip.kind === kind).map((chip) => {
              const selected = chip.kind === "cause" && hasCauseWord(memo, chip.word);
              const tone = selected
                ? // bg-primary はアプリ全体で橙のグラデーションに上書きされ、border-primary は藍色のまま残るので枠は透明にする
                  "border-transparent bg-primary text-primary-foreground"
                : "border-default-300 bg-default-50 text-default-600";
              return (
                <button
                  key={chip.word}
                  type="button"
                  disabled={isDisabled}
                  aria-pressed={chip.kind === "cause" ? selected : undefined}
                  onClick={() => handlePress(chip)}
                  className={`relative flex h-8 items-center gap-0.5 rounded-full border px-2 text-[11px] font-bold transition-colors after:absolute after:inset-x-0 after:-inset-y-[7px] after:content-[''] disabled:opacity-50 ${tone}`}
                >
                  {/* 行の型は行を足すボタンなので「＋」を付ける(2行目は幅に余裕がある) */}
                  {chip.kind === "line" && <LuPlus className="h-3 w-3" />}
                  {chip.label}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <MatchMemoHint />
    </div>
  );
}
