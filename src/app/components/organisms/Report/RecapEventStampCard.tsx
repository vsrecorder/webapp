"use client";

import { getImageProps } from "next/image";
import type { ReactNode } from "react";
import { LuFlag, LuGlobe, LuLayers } from "react-icons/lu";

import RecapCardFrame, { TONE } from "@app/components/organisms/Report/RecapCardFrame";
import {
  chooseStampLayout,
  STAMP_ROW_GAP,
  STAMP_ROW_ICON,
  STAMP_ROW_LABEL_GAP,
  STAMP_ROW_LABEL_HEIGHT,
  stampsToDraw,
  totalEventStamps,
  type EventStampRow,
  type StampLayout,
} from "@app/utils/eventStamps";
import {
  periodHeadingFontSize,
  periodParticle,
  periodPossessive,
  type RecapPeriod,
} from "@app/utils/recapPeriod";

type Props = {
  period: RecapPeriod;
  // 格の順に並べ、行数の上限に収めたもの(utils/eventStamps の limitEventStampRows を通す)
  rows: EventStampRow[];
};

const t = TONE.teal;

/*
 * 大会スタンプ。その期間に参加した大会を1大会＝1スタンプで、種類ごとの行に並べる。
 *
 * 行は舞台の格の順(大型大会 → シティリーグ → … → Tonamel・自由形式)で、
 * 大型大会とシティリーグのスタンプだけ金の★にする。回数の多いジムバトルより、
 * 1回のシティリーグが目に入るようにするため(並べ方の考え方は utils/eventStamps)。
 *
 * スタンプの大きさは回数に応じて utils/eventStamps の chooseStampLayout が決める。
 * ここの寸法(アイコン・種類名の行・行間)はその計算と同じ定数を使うこと。
 */
export default function RecapEventStampCard({ period, rows }: Props) {
  const total = totalEventStamps(rows);
  const layout = chooseStampLayout(rows);
  const hasStar = rows.some((row) => row.star);

  return (
    <RecapCardFrame
      tone="teal"
      period={period}
      bottom={
        // 公式の参加回数と食い違って見えないよう、数え方をカード単体で分かるようにしておく
        <span style={{ fontSize: 26, color: t.sub }} className="font-bold">
          {hasStar
            ? "★は大型大会・シティリーグ。同じ大会は何戦しても1つと数えます"
            : "同じ大会は何戦記録しても1つと数えます"}
        </span>
      }
    >
      <div className="flex flex-col" style={{ gap: 32, marginTop: -20 }}>
        <div className="flex flex-col" style={{ gap: 4 }}>
          <span
            style={{
              fontSize: periodHeadingFontSize(period, 44),
              lineHeight: 1.35,
              color: t.fg,
              opacity: 0.9,
            }}
          >
            {periodPossessive(period)}
            {periodParticle(period)}集めた
          </span>
          <div className="flex items-end justify-between" style={{ gap: 24 }}>
            <span style={{ fontSize: 44, lineHeight: 1.35, color: t.fg, opacity: 0.9 }}>
              大会スタンプ
            </span>
            <span
              style={{
                fontSize: 150,
                lineHeight: 0.82,
                letterSpacing: "-0.045em",
                color: t.accent,
              }}
              className="font-black tabular-nums"
            >
              {total}
              {/* 数字側の負の字送りが後続の全角文字に食い込むため、単位側で相殺する */}
              <span
                style={{ fontSize: 60, letterSpacing: 0, marginLeft: 12 }}
                className="font-bold"
              >
                個
              </span>
            </span>
          </div>
        </div>

        <div
          className="flex flex-col"
          style={{ gap: STAMP_ROW_GAP, paddingTop: 28, borderTop: `2px solid ${t.rule}` }}
        >
          {rows.map((row) => (
            <StampRow key={row.kind} row={row} layout={layout} />
          ))}
        </div>
      </div>
    </RecapCardFrame>
  );
}

function StampRow({ row, layout }: { row: EventStampRow; layout: StampLayout }) {
  const { drawn, overflow } = stampsToDraw(row.count, layout);

  return (
    <div className="flex items-center" style={{ gap: 24 }}>
      <RowIcon row={row} />

      <div className="flex min-w-0 flex-1 flex-col" style={{ gap: STAMP_ROW_LABEL_GAP }}>
        <span
          style={{
            fontSize: 24,
            lineHeight: `${STAMP_ROW_LABEL_HEIGHT}px`,
            color: "rgba(255, 255, 255, 0.75)",
          }}
          className="truncate font-bold"
        >
          {row.label}
        </span>
        <div className="flex flex-wrap" style={{ gap: layout.gap }}>
          {Array.from({ length: drawn }, (_, index) => (
            <Stamp key={index} row={row} size={layout.size} />
          ))}
          {overflow > 0 && (
            <span
              style={{
                width: layout.size * 2 + layout.gap,
                height: layout.size,
                borderRadius: layout.size / 2,
                fontSize: Math.round(layout.size * 0.5),
                backgroundColor: "rgba(255, 255, 255, 0.2)",
              }}
              className="flex items-center justify-center font-black tabular-nums"
            >
              +{overflow}
            </span>
          )}
        </div>
      </div>

      <span
        style={{ width: 140, fontSize: 56, lineHeight: 1 }}
        className="shrink-0 text-right font-black tabular-nums"
      >
        {row.count}
        <span style={{ fontSize: 26 }} className="font-bold">
          回
        </span>
      </span>
    </div>
  );
}

/*
 * 行の先頭のアイコン。公式イベントは記録カードと同じ種別アイコン。
 *
 * アイコンは外部 CDN にあり、書き出し(captureImage)はそのままだと CORS で取れず透明になる。
 * next/image の最適化 API を通して同一オリジン(/_next/image)にし、素の <img> で置く
 * (書き出しの読み込み待ちは <img> しか見ない。HeroUI の <Image> は複製時点で透明のことがある)。
 * srcset は付けない。書き出しの複製で候補の選び直しが起きないよう、1つの URL に決め打つ。
 */
function RowIcon({ row }: { row: EventStampRow }) {
  if (row.iconUrl) {
    // 元画像は 180px 角。表示は 72px で、書き出しは @2x なので、元の大きさのまま取る
    const { props } = getImageProps({
      src: row.iconUrl,
      alt: "",
      width: 180,
      height: 180,
    });

    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={props.src}
        alt={row.label}
        width={STAMP_ROW_ICON}
        height={STAMP_ROW_ICON}
        loading="eager"
        decoding="async"
        style={{ width: STAMP_ROW_ICON, height: STAMP_ROW_ICON }}
        className="shrink-0 object-contain"
      />
    );
  }

  const icon: ReactNode =
    row.kind === "tonamel" ? (
      <LuGlobe size={40} aria-hidden />
    ) : row.kind === "unofficial" ? (
      <LuFlag size={40} aria-hidden />
    ) : (
      <LuLayers size={40} aria-hidden />
    );

  return (
    <div
      style={{
        width: STAMP_ROW_ICON,
        height: STAMP_ROW_ICON,
        borderRadius: 16,
        backgroundColor: "rgba(255, 255, 255, 0.16)",
        color: t.fg,
      }}
      className="flex shrink-0 items-center justify-center"
    >
      {icon}
    </div>
  );
}

/*
 * スタンプ1つ。
 * - 大型大会・シティリーグ: 金の地に★
 * - そのほかの公式イベント: 白の地に面の色の輪
 * - Tonamel・自由形式・まとめた行: 白の輪だけ(公式と見分ける)
 *
 * 輪は box-shadow ではなく border で描く。iOS の書き出しは複数層の影を
 * 硬い帯として焼き込むことがある。
 */
function Stamp({ row, size }: { row: EventStampRow; size: number }) {
  if (row.star) {
    const star = Math.round(size * 0.6);
    return (
      <span
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: t.accent,
          color: t.bg,
        }}
        className="flex shrink-0 items-center justify-center"
      >
        <svg
          aria-hidden="true"
          width={star}
          height={star}
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" />
        </svg>
      </span>
    );
  }

  const ring = Math.max(2, Math.round(size * 0.075));

  if (row.iconUrl) {
    const inner = Math.round(size * 0.6);
    return (
      <span
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: "#ffffff",
        }}
        className="flex shrink-0 items-center justify-center"
      >
        <span
          style={{
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            border: `${ring}px solid ${t.bg}`,
          }}
          className="box-border"
        />
      </span>
    );
  }

  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        border: `${ring}px solid rgba(255, 255, 255, 0.85)`,
      }}
      className="box-border shrink-0"
    />
  );
}
