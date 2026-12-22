"use client";

import RecapCardFrame, { TONE } from "@app/components/organisms/Report/RecapCardFrame";
import RecapStats, {
  RecapStatUnit,
  type RecapStatItem,
} from "@app/components/organisms/Report/RecapStats";
import { periodSubjectPrefix, type RecapPeriod } from "@app/utils/recapPeriod";
import { winStreakRangeLabel, type YearWinStreak } from "@app/utils/yearWinStreak";

type Props = {
  period: RecapPeriod;
  // その年の最長の連勝と、いちばん対戦した日(utils/yearWinStreak の yearWinStreak)
  winStreak: YearWinStreak;
};

const t = TONE.flame;

/*
 * 年のレポートの「最長の連勝」。その年にいちばん長く続いた連勝を主役にし、
 * 下段にいちばん対戦した日を添える。
 *
 * 連続記録(RecapStreakCard。記録を続けた週数)とは別の話なので、言葉を分けている
 * (こちらは「連勝」、あちらは「週連続」)。
 */
export default function RecapWinStreakCard({ period, winStreak }: Props) {
  const { streak, busiestDay } = winStreak;
  const range = winStreakRangeLabel(streak);

  const items: RecapStatItem[] = [];
  if (busiestDay) {
    const [, month, day] = busiestDay.date.split("-").map(Number);
    const draws = Math.max(0, busiestDay.total_matches - busiestDay.wins - busiestDay.losses);
    items.push(
      {
        label: "いちばん対戦した日",
        value: (
          <>
            {month}
            <RecapStatUnit>月</RecapStatUnit>
            {day}
            <RecapStatUnit>日</RecapStatUnit>
          </>
        ),
      },
      {
        label: "その日の対戦",
        value: String(busiestDay.total_matches),
        unit: "戦",
        note: ` ${busiestDay.wins}勝${busiestDay.losses}敗${draws > 0 ? `${draws}分` : ""}`,
      },
    );
  }

  return (
    <RecapCardFrame
      tone="flame"
      period={period}
      bottom={items.length > 0 ? <RecapStats tone="flame" items={items} /> : undefined}
    >
      <div className="flex flex-col" style={{ gap: 28, marginTop: -20 }}>
        <span style={{ fontSize: 48, lineHeight: 1.35, color: t.fg, opacity: 0.9 }}>
          {periodSubjectPrefix(period)}最長の連勝は
        </span>
        <span
          style={{ fontSize: 280, lineHeight: 0.85, letterSpacing: "-0.05em" }}
          className="font-black tabular-nums"
        >
          {streak.count}
          {/* 数字側の負の字送りが後続の全角文字に食い込むため、単位側で相殺する */}
          <span
            style={{ fontSize: 120, letterSpacing: "-0.02em", marginLeft: 24 }}
            className="font-bold"
          >
            連勝
          </span>
        </span>
        {range && (
          <span style={{ fontSize: 40, color: t.sub }} className="font-bold tabular-nums">
            {range}
          </span>
        )}
      </div>
    </RecapCardFrame>
  );
}
