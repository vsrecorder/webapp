"use client";

import RecapCardFrame, { TONE } from "@app/components/organisms/Report/RecapCardFrame";
import RecapStats, { type RecapStatItem } from "@app/components/organisms/Report/RecapStats";
import { YearTrophiesType } from "@app/types/year_report";
import { periodPossessive, periodSubjectPrefix, type RecapPeriod } from "@app/utils/recapPeriod";
import { tagTextColor } from "@app/utils/tagColor";
import { PERFECT_EVENT_MIN_MATCHES } from "@app/utils/yearTrophies";

type Props = {
  period: RecapPeriod;
  // 順位ごとの入賞の回数と、全勝した大会の数(BFF /api/users/[id]/report/year が数える。数え方は utils/yearTrophies)
  trophies: YearTrophiesType;
};

const t = TONE.bronze;

/*
 * 年のレポートの「入賞のまとめ」。優勝・準優勝・ベスト4…の回数を上の順位から並べる。
 *
 * 順位のピルは、記録に付けた大会順位のタグと同じ名前・配色のまま出す
 * (記録カード・思い出の大会・シティリーグ結果と揃える)。
 * 入賞が無く全勝した大会だけがある人には、全勝の回数を主役にして出す。
 */
export default function RecapTrophyCard({ period, trophies }: Props) {
  const { placements, total, perfect_events: perfect, official_cityleague: official } = trophies;

  // 入賞が無い人: 全勝した大会の数だけを出す
  if (total === 0) {
    if (perfect === 0) return null;

    return (
      <RecapCardFrame
        tone="bronze"
        period={period}
        bottom={
          <span style={{ fontSize: 36, lineHeight: 1.45 }} className="font-bold">
            {PERFECT_EVENT_MIN_MATCHES}戦以上を、
            <br />
            1つも落とさずに終えた大会の数です。
          </span>
        }
      >
        <div className="flex flex-col" style={{ gap: 28, marginTop: -40 }}>
          <span style={{ fontSize: 48, lineHeight: 1.35, color: t.fg, opacity: 0.9 }}>
            {periodSubjectPrefix(period)}全勝した大会は
          </span>
          <HeroCount count={perfect} size={280} />
        </div>
      </RecapCardFrame>
    );
  }

  /*
   * 順位の行は、数が少ないときは大きく組む。6行まで並ぶので、多いときは行も主役の数字も詰める
   * (6行と下段の2項目がそろっても、見出しが上の帯に詰まらない大きさにしてある。大きくするときは
   * 順位を6つ並べて撮って確かめること)。
   */
  const compact = placements.length > 3;
  const pillFontSize = compact ? 36 : 46;
  const countFontSize = compact ? 60 : 80;

  const items: RecapStatItem[] = [];
  if (perfect > 0) {
    items.push({ label: "全勝した大会", value: String(perfect), unit: "回" });
  }
  if (official > 0) {
    items.push({ label: "うちシティリーグの公式結果", value: String(official), unit: "回" });
  }

  return (
    <RecapCardFrame
      tone="bronze"
      period={period}
      bottom={
        <div className="flex flex-col" style={{ gap: compact ? 20 : 28 }}>
          {items.length > 0 && <RecapStats tone="bronze" items={items} />}
          {/* 何を数えたかがカード単体で分かるようにしておく */}
          <span style={{ fontSize: 24, color: t.sub }} className="font-bold">
            {official > 0
              ? "記録に付けた順位のタグと、連携したプレイヤーIDの公式結果から数えています"
              : "記録に付けた順位のタグから数えています"}
          </span>
        </div>
      }
    >
      <div className="flex flex-col" style={{ gap: 24 }}>
        <span style={{ fontSize: 44, lineHeight: 1.35, color: t.fg, opacity: 0.9 }}>
          {periodPossessive(period)}の
          <span style={{ color: t.accent }} className="font-black">
            入賞
          </span>
        </span>
        <HeroCount count={total} size={compact ? 160 : 200} />
      </div>

      <div className="flex flex-col" style={{ gap: compact ? 12 : 26 }}>
        {placements.map((placement) => (
          <div
            key={placement.rank}
            className="flex items-center justify-between"
            style={{ gap: 24 }}
          >
            <span
              style={{
                fontSize: pillFontSize,
                lineHeight: 1,
                padding: compact ? "12px 28px" : "18px 38px",
                borderRadius: 999,
                backgroundColor: placement.color || "rgba(255, 255, 255, 0.2)",
                color: placement.color
                  ? tagTextColor(placement.color, placement.text_color)
                  : t.fg,
              }}
              className="shrink-0 whitespace-nowrap font-black"
            >
              {placement.name}
            </span>
            {/* ピルと回数のあいだを点線でつなぎ、行として読めるようにする */}
            <span
              style={{ borderBottom: `3px dotted ${t.rule}`, height: 0 }}
              className="min-w-0 flex-1"
            />
            <span
              style={{ fontSize: countFontSize, lineHeight: 1, letterSpacing: "-0.02em" }}
              className="shrink-0 font-black tabular-nums"
            >
              {placement.count}
              <span
                style={{ fontSize: countFontSize * 0.5, marginLeft: 6, color: t.sub }}
                className="font-bold"
              >
                回
              </span>
            </span>
          </div>
        ))}
      </div>
    </RecapCardFrame>
  );
}

function HeroCount({ count, size }: { count: number; size: number }) {
  return (
    <span
      style={{ fontSize: size, lineHeight: 0.85, letterSpacing: "-0.05em", color: t.accent }}
      className="font-black tabular-nums"
    >
      {count}
      {/* 数字側の負の字送りが後続の全角文字に食い込むため、単位側で相殺する */}
      <span
        style={{ fontSize: size * 0.42, letterSpacing: "-0.02em", marginLeft: 20 }}
        className="font-bold"
      >
        回
      </span>
    </span>
  );
}
