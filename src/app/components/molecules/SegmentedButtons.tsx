"use client";

import { ReactNode } from "react";

export type SegmentedOption<K extends string> = {
  key: K;
  label: ReactNode;
  title?: string;
};

type Props<K extends string> = {
  options: readonly SegmentedOption<K>[];
  value: K;
  onChange: (value: K) => void;
  ariaLabel: string;
  // radiogroup は「状態の切り替え」(利用中/アーカイブ済み)、group は「表示の切り替え」(リスト/ギャラリー)
  role?: "radiogroup" | "group";
  // 溝(トラック)と選択中のつまみの色。既定は default-100 の溝に background のつまみ
  trackClassName?: string;
  selectedClassName?: string;
  className?: string;
  // md は全体で 32px。lg は 40px で、画面上部のタブ(記録一覧・記録作成・大会結果)と同じ縦幅
  size?: "md" | "lg";
};

// 溝とつまみの寸法。lg はタブ(tab h-8 + tabList p-1)と同じ組み立てで、文字の大きさもタブと同じ 14px。
// デッキ一覧はこれを横に2つ並べるので、360px 幅の端末でも「アーカイブ済み」「ギャラリー」が
// 折り返さず収まるよう、文字の左右とアイコンとの間を詰めている。360px 未満では収まらないので 11px に落とす。
// lg のつまみは等分(flex-1)にせず、文字の長さに応じて幅を分ける(flex-auto)。等分だと、長い方の
// 「アーカイブ済み」だけ左右の空きが 3px に詰まる
const TRACK_SIZE = { md: "rounded-lg p-0.5", lg: "rounded-xl p-1" } as const;
const BUTTON_SIZE = {
  md: "flex-1 gap-1 rounded-md px-1.5 py-1.5 text-[0.6875rem] leading-4",
  lg: "h-8 flex-auto gap-0.5 rounded-lg px-[3px] text-[0.6875rem] leading-4 min-[360px]:text-sm min-[390px]:gap-1",
} as const;

/*
 * 左右(または複数)に分けたピル型の切り替え。デッキ一覧のヘッダ行で
 * 「利用中／アーカイブ済み」と「リスト／ギャラリー」が同じ大きさ・同じ見た目で並ぶように、
 * 文字の大きさ(md は 0.6875rem)・余白・折り返し禁止をここで1か所に持つ
 * (狭い端末(360px幅)でも「ギャラリー」「アーカイブ済み」が折り返さない値)。
 *
 * 行の高さ(leading-4)も明示する。素の line-height 1.5 だと 16.5px になって全体が 32.5px になり、
 * 読み込み中の骨格(md は h-8=32px)と 0.5px ずれて、実体に切り替わった瞬間に一覧が 1px 下がる。
 */
export default function SegmentedButtons<K extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  role = "group",
  trackClassName = "bg-default-100",
  selectedClassName = "bg-background text-foreground shadow-sm",
  className = "",
  size = "md",
}: Props<K>) {
  return (
    <div
      role={role}
      aria-label={ariaLabel}
      className={`flex w-full items-center gap-0.5 ${TRACK_SIZE[size]} ${trackClassName} ${className}`}
    >
      {options.map((option) => {
        const selected = value === option.key;
        return (
          <button
            key={option.key}
            type="button"
            role={role === "radiogroup" ? "radio" : undefined}
            aria-checked={role === "radiogroup" ? selected : undefined}
            aria-pressed={role === "group" ? selected : undefined}
            title={option.title}
            onClick={() => onChange(option.key)}
            className={`flex items-center justify-center whitespace-nowrap ${BUTTON_SIZE[size]} font-bold transition-colors ${
              selected ? selectedClassName : "text-default-500"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
