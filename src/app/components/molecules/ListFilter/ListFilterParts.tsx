"use client";

import { ReactNode } from "react";

/*
 * 一覧の絞り込みのシートで使う小さな部品(記録一覧・デッキ一覧で共通)。
 */

// 選択肢のチップ(種別・タグ・期間の切り替え)。選択中は塗りで示す
export function OptionChip({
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

// 選択肢のチップを並べる枠。中央に寄せて並べ、1行に収まらなければ折り返す(折り返した行も行ごとに中央)。
// 記録一覧・デッキ一覧のシートで共通(中央寄せは運営者の指示、2026-12-25。見出しと説明文は左のまま)
export function OptionChipGroup({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-center gap-2">{children}</div>;
}

export function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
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
export function NativeSelect({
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
