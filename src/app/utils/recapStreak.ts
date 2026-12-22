import { UserStreakType } from "@app/types/streak";
import { todayJSTDateString } from "@app/utils/date";
import { type RecapPeriod } from "@app/utils/recapPeriod";
import { isFeaturedReportYear } from "@app/utils/year";

/*
 * 連続記録のカード(RecapStreakCard)を出すかと、どちらの数字を主役にするか。
 *
 *   - "current": いま続いている週数(週・月のレポートはこれだけ)
 *   - "longest": これまでの最長の週数(年のレポートだけ)
 *
 * 連続記録は「いま何週続いているか」であって期間の集計ではない。過去の環境のふりかえりに
 * 現在値を混ぜると読み違えるため、環境別では出さない。週・月は「直近」のふりかえりなので
 * 現在値と噛み合い、途切れている人に「0週連続」を見せても意味がないので続いている人だけに出す。
 *
 * 年のふりかえりは、いま途切れていても「いちばん続いた週数」に意味がある(年末に見る人の多くは、
 * 途中で途切れた連続記録を持っている)。いまの連続が最長に並んでいる人には、週・月と同じ
 * 「更新中」の見せ方のほうが合うので "current" のままにする。
 * 最長記録は通算の値で、その年の中だけの記録ではない(カードの文言もそう書く)。
 *
 * 年のふりかえりでも、出すのはその年の12月と翌年の1月だけ(入口でいちばん上に置く時期と同じ。
 * utils/year の isFeaturedReportYear)。終わって何か月も経った年のふりかえりに、いまの週数や
 * その後に伸びた最長記録を混ぜると、環境別と同じ読み違いになる。
 */
export type RecapStreakVariant = "current" | "longest";

// 「最長」を出す最低の週数。1週は「続いた」と言えない
export const MIN_LONGEST_WEEKS = 2;

export function recapStreakVariant(
  period: RecapPeriod,
  streak: Pick<UserStreakType, "current_weeks" | "longest_weeks"> | null | undefined,
  today: string = todayJSTDateString(),
): RecapStreakVariant | null {
  if (!streak || period.kind === "environment") return null;

  const { current_weeks: current, longest_weeks: longest } = streak;

  if (period.kind === "year") {
    if (!isFeaturedReportYear(period.year, today)) return null;
    if (current > 0 && current >= longest) return "current";
    return longest >= MIN_LONGEST_WEEKS ? "longest" : null;
  }

  return current > 0 ? "current" : null;
}
