"use client";

import RecapCardFrame, { TONE } from "@app/components/organisms/Report/RecapCardFrame";
import RecapStats, { type RecapStatItem } from "@app/components/organisms/Report/RecapStats";
import { periodSubjectPrefix, type RecapPeriod } from "@app/utils/recapPeriod";
import { type YearMonthlySummary } from "@app/utils/yearMonthly";

type Props = {
  period: RecapPeriod;
  // 12か月ぶんの対戦数(utils/yearMonthly の buildYearMonthly)。peak が無い(1戦も無い)年は出さない
  monthly: YearMonthlySummary;
};

// 棒を描く領域の高さ。いちばん対戦した月がこの高さになる
const BAR_AREA_HEIGHT = 300;
// 対戦のあった月の棒の最低の高さ。1戦の月が線に埋もれないようにする
const BAR_MIN_HEIGHT = 10;

/*
 * 年のレポートの2枚目。12か月の対戦数を棒で並べ、いちばん対戦した月を主役にする。
 *
 * 月や環境のレポートには無い、年だけの見せ方。どの月に打ち込んだかが一目で分かる。
 * 棒は面の色に沈めた白で、いちばん対戦した月だけ主役の色にする。
 */
export default function RecapMonthlyCard({ period, monthly }: Props) {
  const t = TONE.rose;
  const { rows, peak, activeMonths, bestRate } = monthly;
  if (!peak) return null;

  const totalMatches = rows.reduce((sum, row) => sum + row.totalMatches, 0);
  const perMonth = activeMonths > 0 ? totalMatches / activeMonths : 0;

  const items: RecapStatItem[] = [
    { label: "対戦した月", value: String(activeMonths), unit: "か月" },
    {
      label: "対戦した月の平均",
      // 100戦を超えると小数まで出す幅が無いので、整数にする
      value: perMonth >= 100 ? String(Math.round(perMonth)) : perMonth.toFixed(1),
      unit: "戦",
    },
  ];
  if (bestRate) {
    items.push({
      // 列の幅(約260px)に1行で収まる長さにする
      label: "勝率が最高の月",
      value: String(bestRate.month),
      unit: "月",
      note: ` ${(bestRate.winRate * 100).toFixed(1)}%`,
    });
  }

  return (
    <RecapCardFrame
      tone="rose"
      period={period}
      bottom={<RecapStats tone="rose" items={items} />}
    >
      <div className="flex flex-col" style={{ gap: 8, marginTop: -20 }}>
        <span style={{ fontSize: 44, lineHeight: 1.35, color: t.fg, opacity: 0.9 }}>
          {periodSubjectPrefix(period)}いちばん対戦した月は
        </span>
        <div className="flex items-end" style={{ gap: 28 }}>
          <span
            style={{
              fontSize: 220,
              lineHeight: 0.85,
              letterSpacing: "-0.045em",
              color: t.accent,
            }}
            className="font-black tabular-nums"
          >
            {peak.month}
            {/* 数字側の負の字送りが後続の全角文字に食い込むため、単位側で相殺する */}
            <span
              style={{ fontSize: 100, letterSpacing: 0, marginLeft: 16 }}
              className="font-bold"
            >
              月
            </span>
          </span>
          <span
            style={{ fontSize: 44, color: t.fg, opacity: 0.9, paddingBottom: 6 }}
            className="font-bold tabular-nums"
          >
            {peak.totalMatches}戦
          </span>
        </div>
      </div>

      <div
        className="grid items-end"
        style={{ gridTemplateColumns: "repeat(12, minmax(0, 1fr))", columnGap: 14 }}
      >
        {rows.map((row) => {
          const isPeak = row.month === peak.month;
          const height =
            row.totalMatches > 0
              ? Math.max(
                  BAR_MIN_HEIGHT,
                  Math.round((row.totalMatches / peak.totalMatches) * BAR_AREA_HEIGHT),
                )
              : 0;

          return (
            <div key={row.month} className="flex flex-col items-center" style={{ gap: 10 }}>
              <span
                style={{
                  fontSize: 24,
                  lineHeight: 1,
                  color: isPeak ? t.accent : t.fg,
                  // 対戦の無い月は数字を出さない(0 が並ぶと棒より目立つ)
                  visibility: row.totalMatches > 0 ? "visible" : "hidden",
                }}
                className="font-black tabular-nums"
              >
                {row.totalMatches}
              </span>
              <div
                style={{
                  width: "100%",
                  height,
                  borderRadius: 8,
                  backgroundColor: isPeak ? t.accent : "rgba(255, 255, 255, 0.4)",
                }}
              />
              {/* 対戦の無い月にも足場の線を引いて、12か月が並んでいることを見せる */}
              <div
                style={{
                  width: "100%",
                  height: 4,
                  borderRadius: 2,
                  marginTop: -4,
                  backgroundColor: isPeak ? t.accent : t.rule,
                }}
              />
              <span
                style={{
                  fontSize: 24,
                  lineHeight: 1,
                  color: isPeak ? t.accent : t.sub,
                }}
                className="font-bold tabular-nums"
              >
                {row.month}
                <span style={{ fontSize: 16 }}>月</span>
              </span>
            </div>
          );
        })}
      </div>
    </RecapCardFrame>
  );
}
