"use client";

import type { ReactNode } from "react";

import {
  periodKindLabel,
  periodShortLabel,
  type RecapPeriod,
} from "@app/utils/recapPeriod";

/*
 * 月次ふりかえりカードの共通枠。
 *
 * 実寸は 1080×1350(4:5)で固定する。captureThemedPng に
 * { targetWidth: CARD_WIDTH, bare: true, desiredPixelRatio: 2 } を渡すことで、
 * 余白もサービスフッターも付けずに、このカードの見た目をそのまま書き出す
 * (KizunaHeaderCard と同じ考え方。サービス表記はカード自身が内包する)。
 *
 * 4:5 なのは X のタイムラインで縦に大きく表示される比率のため。
 * 9:16 にすると X 側で上下が切れる。
 *
 * 配色は面ごとの単色ベタで、グラデーションは使わない。
 * (utils/ogImage.tsx と同じ理由。グラデにすると PNG が圧縮できず数倍に肥大する)
 */

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

export type RecapTone =
  | "primary"
  | "secondary"
  | "dark"
  | "amber"
  | "teal"
  | "rose"
  | "indigo"
  | "plum"
  | "ocean"
  | "flame"
  | "bronze"
  | "light";

type ToneStyle = {
  bg: string;
  fg: string;
  // ラベルや補足に使う、地に沈めた文字色
  sub: string;
  // 主役の数字に使う色
  accent: string;
  // 区切り線
  rule: string;
  // 面に重ねるグラデーション(ブランドの面だけ)。描けない環境では bg の単色が見える
  bgImage?: string;
};

// ブランドのグラデーション(globals.css の --brand-gradient と同じ blue-600 → indigo-600 → violet-700)。
// 書き出し画像にも写るよう、CSS 変数ではなく色を直接書く
export const BRAND_GRADIENT =
  "linear-gradient(to bottom right in oklab, #2563eb, #4f46e5, #6d28d9)";

export const TONE: Record<RecapTone, ToneStyle> = {
  // ブランドの primary はヘッダー・ボタンと同じグラデーション(単色の控えは中心の indigo-600)。
  // secondary(#7828c8) は @heroui/theme の既定値
  primary: {
    bg: "#4f46e5",
    bgImage: BRAND_GRADIENT,
    fg: "#ffffff",
    sub: "rgba(255, 255, 255, 0.6)",
    accent: "#fbbf24",
    rule: "rgba(255, 255, 255, 0.25)",
  },
  secondary: {
    bg: "#7828c8",
    fg: "#ffffff",
    sub: "rgba(255, 255, 255, 0.6)",
    accent: "#fbbf24",
    rule: "rgba(255, 255, 255, 0.25)",
  },
  // OGP画像(utils/ogImage.tsx)と同じ地色・罫線色
  dark: {
    bg: "#0f172a",
    fg: "#ffffff",
    sub: "rgba(255, 255, 255, 0.45)",
    accent: "#fbbf24",
    rule: "rgba(148, 163, 184, 0.25)",
  },
  // ストリークは画面側でも warning(#f5a524) を当てているため、その色を面にする。
  // 明るい面なので文字は暗色に反転させる。
  amber: {
    bg: "#f5a524",
    fg: "#0f172a",
    sub: "rgba(15, 23, 42, 0.55)",
    accent: "#0f172a",
    rule: "rgba(15, 23, 42, 0.2)",
  },
  // 大会スタンプ(RecapEventStampCard)。他のカードと続けて並べても面が切り替わって見えるよう、
  // 既存のどの面とも違う色相にする(teal-700。白文字とのコントラストは 5.5:1)
  teal: {
    bg: "#0f766e",
    fg: "#ffffff",
    sub: "rgba(255, 255, 255, 0.65)",
    accent: "#fbbf24",
    rule: "rgba(255, 255, 255, 0.22)",
  },
  /*
   * ここから下(light の手前まで)は年のレポートだけに出るカードの面。年はカードが多いので、
   * 続けて並べても面が切り替わって見えるよう、既存のどの面とも違う色にする
   * (白文字とのコントラストはどれも 5:1 以上)。
   */
  // 月ごとの対戦数(RecapMonthlyCard)。rose-700
  rose: {
    bg: "#be123c",
    fg: "#ffffff",
    sub: "rgba(255, 255, 255, 0.7)",
    accent: "#fbbf24",
    rule: "rgba(255, 255, 255, 0.25)",
  },
  // 思い出の大会(RecapMemorableEventsCard)。indigo-900
  indigo: {
    bg: "#312e81",
    fg: "#ffffff",
    sub: "rgba(255, 255, 255, 0.6)",
    accent: "#fbbf24",
    rule: "rgba(255, 255, 255, 0.2)",
  },
  // デッキのレシピ(RecapDeckListCard)。相棒デッキ(secondary)の続きに見えるよう、同じ紫の暗い側(purple-950)
  plum: {
    bg: "#3b0764",
    fg: "#ffffff",
    sub: "rgba(255, 255, 255, 0.6)",
    accent: "#fbbf24",
    rule: "rgba(255, 255, 255, 0.2)",
  },
  // 得意な相手・苦手な相手(RecapMatchupCard)。相手のデッキ(dark)の続きなので寒色のまま、明るい側へ(sky-800)
  ocean: {
    bg: "#075985",
    fg: "#ffffff",
    sub: "rgba(255, 255, 255, 0.65)",
    accent: "#fbbf24",
    rule: "rgba(255, 255, 255, 0.22)",
  },
  // 最長の連勝(RecapWinStreakCard)。勢いの面(orange-700)。主役の数字は金だと地に沈むので白で組む
  flame: {
    bg: "#c2410c",
    fg: "#ffffff",
    sub: "rgba(255, 255, 255, 0.72)",
    accent: "#ffffff",
    rule: "rgba(255, 255, 255, 0.28)",
  },
  // 入賞のまとめ(RecapTrophyCard)。メダルの色が映えるよう、暗い銅色(amber-950 寄り)に金の数字
  bronze: {
    bg: "#451a03",
    fg: "#ffffff",
    sub: "rgba(255, 255, 255, 0.6)",
    accent: "#fbbf24",
    rule: "rgba(255, 255, 255, 0.18)",
  },
  // 最後の1枚だけアプリの地色(globals.css の app-dot-bg と同じ #fafcff)に戻す
  light: {
    bg: "#fafcff",
    fg: "#0f172a",
    sub: "rgba(15, 23, 42, 0.4)",
    // 主役の数字はブランドの藍(hero.ts の primary と同じ indigo-600)
    accent: "#4f46e5",
    rule: "rgba(15, 23, 42, 0.12)",
  },
};

type Props = {
  tone: RecapTone;
  period: RecapPeriod;
  // カードの主役。上下の見出し・フッターとの間に分散して置かれる
  children: ReactNode;
  // フッターのすぐ上に置く要素（数値の列や締めの一文）。フッターとは詰めて配置する
  bottom?: ReactNode;
  // 既定のサービス表記を差し替える(最後の1枚だけ大きく見せる)
  footer?: ReactNode;
};

export default function RecapCardFrame({
  tone,
  period,
  children,
  bottom,
  footer,
}: Props) {
  const t = TONE[tone];

  return (
    <div
      style={{
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        padding: 88,
        backgroundColor: t.bg,
        backgroundImage: t.bgImage,
        color: t.fg,
      }}
      className="box-border flex flex-col justify-between overflow-hidden"
    >
      <div className="flex items-baseline justify-between">
        <span
          style={{ fontSize: 28, letterSpacing: "0.2em", color: t.sub }}
          className="font-bold"
        >
          {periodKindLabel(period)}
        </span>
        <span
          style={{ fontSize: 28, letterSpacing: "0.1em", color: t.fg, opacity: 0.85 }}
          className="font-bold tabular-nums"
        >
          {periodShortLabel(period)}
        </span>
      </div>

      {children}

      <div className="flex flex-col" style={{ gap: 44 }}>
        {bottom}
        {footer ?? <RecapServiceMark tone={tone} />}
      </div>
    </div>
  );
}

/*
 * カード内に置くサービス表記。
 *
 * bare 書き出しでは captureImage 側のフッターが付かないため、カードが自前で持つ。
 * アイコンは素の <img>(next/image でも HeroUI の <Image> でもない)にする。
 * 書き出しはDOMを複製して描画するため、読み込み完了まで透明になる実装だと
 * 複製時点で写らないことがある(PokemonSprite が素の <img> を使うのと同じ理由)。
 */
export function RecapServiceMark({ tone }: { tone: RecapTone }) {
  const t = TONE[tone];

  return (
    <div className="flex items-center" style={{ gap: 22 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icon-512x512.png"
        alt=""
        width={56}
        height={56}
        style={{ borderRadius: 13 }}
      />
      <span style={{ fontSize: 26, color: t.sub }} className="font-bold">
        vsrecorder.mobi
      </span>
    </div>
  );
}
