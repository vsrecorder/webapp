"use client";

import RecapCardFrame, { TONE } from "@app/components/organisms/Report/RecapCardFrame";
import RecapStats from "@app/components/organisms/Report/RecapStats";
import { drawCount } from "@app/components/molecules/UserStat/UserStatSummary";
import { UserStatType } from "@app/types/user_stat";
import {
  periodHeadingFontSize,
  periodSubjectPrefix,
  type RecapPeriod,
} from "@app/utils/recapPeriod";

type Props = {
  period: RecapPeriod;
  stat: UserStatType;
  // その期間に使ったデッキの数。年のレポートだけが渡す(大会の数と並べて、1年の広がりを添える)
  deckCount?: number;
};

// 「大会・イベント 50回 ・ 使ったデッキ 14個」。年のレポートの1枚目だけに添える。
// 大会の数は大会スタンプと同じ数え方(同じ大会は何戦記録しても1つ)。どちらも 0 なら出さない
export function summaryYearLine(stat: UserStatType, deckCount: number): string {
  const eventCount =
    stat.official_event_count + stat.tonamel_event_count + stat.unofficial_event_count;

  return [
    eventCount > 0 ? `大会・イベント ${eventCount}回` : "",
    deckCount > 0 ? `使ったデッキ ${deckCount}個` : "",
  ]
    .filter(Boolean)
    .join(" ・ ");
}

// 1枚目。その期間に何戦したかだけを主役にする。
export default function RecapSummaryCard({ period, stat, deckCount }: Props) {
  const t = TONE.primary;
  const draws = drawCount(stat);
  const yearLine = period.kind === "year" ? summaryYearLine(stat, deckCount ?? 0) : "";

  return (
    <RecapCardFrame
      tone="primary"
      period={period}
      bottom={
        <div className="flex flex-col" style={{ gap: 20 }}>
          <RecapStats
            tone="primary"
            items={[
              { label: "勝ち", value: String(stat.wins) },
              {
                label: "負け",
                value: String(stat.losses),
                // 試合数と勝敗の合計が食い違って見えないよう、引き分けがある月だけ内訳を添える
                note: draws > 0 ? `（${draws}分）` : undefined,
              },
              { label: "勝率", value: (stat.win_rate * 100).toFixed(1), unit: "%" },
            ]}
          />
          {/* 不戦勝・不戦敗は集計から外している(utils/excludeDefaultMatches)。
              このカードは画像にして外へ出るので、公式のスイスドロー成績と数字が
              食い違う理由がカード単体で分かるようにしておく。 */}
          <span style={{ fontSize: 26, color: t.sub }} className="font-bold">
            不戦勝・不戦敗を除いて集計しています
          </span>
        </div>
      }
    >
      <div className="flex flex-col" style={{ gap: 12, marginTop: -40 }}>
        <span
          style={{
            fontSize: periodHeadingFontSize(period, 54),
            lineHeight: 1.35,
            color: t.fg,
            opacity: 0.88,
          }}
        >
          {periodSubjectPrefix(period)}
          {/* 環境名は長いので、読点で行を分けて主語を次の行へ送る（月は短いので分けない） */}
          {period.kind === "environment" && <br />}
          あなたは
        </span>
        <span
          style={{
            fontSize: 300,
            lineHeight: 0.82,
            letterSpacing: "-0.045em",
            color: t.accent,
          }}
          className="font-black tabular-nums"
        >
          {stat.total_matches}
          {/* 数字側の負の字送りが後続の全角文字に食い込むため、単位側で相殺する */}
          <span
            style={{ fontSize: 120, letterSpacing: 0, marginLeft: 28 }}
            className="font-bold"
          >
            戦
          </span>
        </span>
        <span style={{ fontSize: 54, lineHeight: 1.35, color: t.fg, opacity: 0.88 }}>
          を記録しました。
        </span>
        {yearLine && (
          <span
            style={{ fontSize: 34, lineHeight: 1.35, color: t.sub, marginTop: 12 }}
            className="font-bold tabular-nums"
          >
            {yearLine}
          </span>
        )}
      </div>
    </RecapCardFrame>
  );
}
