"use client";

import Link from "next/link";

import { LuArrowRight } from "react-icons/lu";

/*
 * バトルレポート一覧の先頭に置く、年のレポートのタイル。
 *
 * 年のレポートは年に一度の特別な1本なので、月や環境のタイル(RecapPeriodTile)とは別の見た目にして、
 * 今月のタイルより上に置く。面は年のレポートの中のカードと同じ色(紺 → 藍 → 紅)をつなげ、
 * 年の数字を主役の色(レポートの数字と同じ金)で大きく出す。
 */

type Props = {
  href: string;
  // 目印(id)。戻ってきたときにこのタイルの位置へ戻すのに使う
  id?: string;
  // このタイルから同じタブでページを移るとき(新しいタブで開く押し方では呼ばれない)
  onNavigate?: () => void;
  // "2026"
  year: string;
  // 補足（231戦 ・ 勝率 61.5%）
  subtitle: string;
};

// 色はテーマに追従させない(レポートの面と同じく固定色)
const BACKGROUND = "linear-gradient(to bottom right in oklab, #0f172a, #312e81 55%, #be123c)";
const ACCENT = "#fbbf24";
const SUB = "rgba(255, 255, 255, 0.65)";

export default function RecapYearTile({ href, id, onNavigate, year, subtitle }: Props) {
  return (
    <Link
      href={href}
      id={id}
      onNavigate={onNavigate}
      // グラデーションを描けない環境では単色(藍)が見える
      style={{ backgroundColor: "#312e81", backgroundImage: BACKGROUND, color: "#ffffff" }}
      className="group relative flex h-44 flex-col justify-between overflow-hidden rounded-2xl p-5 shadow-md transition-transform active:scale-[0.98]"
    >
      <span style={{ color: SUB }} className="text-[0.625rem] font-bold tracking-[0.2em]">
        ANNUAL REPORT
      </span>

      <div className="flex flex-col gap-1.5">
        <span className="flex items-baseline gap-1.5 font-black leading-none">
          <span style={{ color: ACCENT }} className="text-6xl tracking-tight tabular-nums">
            {year}
          </span>
          <span className="text-xl">年のまとめ</span>
        </span>
        <span style={{ color: SUB }} className="text-xs font-bold tabular-nums">
          {subtitle}
        </span>
      </div>

      <LuArrowRight
        className="absolute right-5 top-1/2 h-5 w-5 -translate-y-1/2 transition-transform group-hover:translate-x-0.5"
        style={{ color: SUB }}
      />
    </Link>
  );
}
