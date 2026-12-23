import {
  UserStatBusiestDayType,
  UserStatHighlightsType,
  UserStatWinStreakType,
} from "@app/types/user_stat_highlights";

/*
 * 年のバトルレポートの「最長の連勝」(RecapWinStreakCard)に出す中身。
 *
 * 連勝の数え方は上流(entity.NewUserStatHighlights)が持つ。ここは出すかどうかと表記だけ。
 */

// カードを出す最低の連勝数。2連勝までは「連勝」を主役にするには短い
// (2026年に対戦を記録した人の最長の連勝は中央値 4。2026-12-23 の本番の集計)
export const MIN_WIN_STREAK_FOR_CARD = 3;

export type YearWinStreak = {
  streak: UserStatWinStreakType;
  // いちばん対戦した日。カードの下段に添える
  busiestDay: UserStatBusiestDayType | null;
};

export function yearWinStreak(
  highlights: UserStatHighlightsType | null | undefined,
): YearWinStreak | null {
  const streak = highlights?.longest_win_streak;
  if (!streak || streak.count < MIN_WIN_STREAK_FOR_CARD) return null;

  return { streak, busiestDay: highlights?.busiest_day ?? null };
}

// "2026-07-19" → "7月19日"。読めなければ空文字
export function monthDayLabel(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  if (!month || !day) return "";
  return `${month}月${day}日`;
}

// 連勝の期間。1日の中で終わっていればその日だけ("7月19日")、またいでいれば "9月1日〜9月20日"
export function winStreakRangeLabel(streak: Pick<UserStatWinStreakType, "from_date" | "to_date">): string {
  const from = monthDayLabel(streak.from_date);
  const to = monthDayLabel(streak.to_date);
  if (!from || !to || from === to) return from || to;
  return `${from}〜${to}`;
}
