import { UserStatMonthlyType } from "@app/types/user_stat_history";
import { monthsOfYear } from "@app/utils/year";

/*
 * 年のバトルレポートの「月ごとの対戦数」カード(RecapMonthlyCard)の中身を組み立てる。
 *
 * 上流の月次履歴は対戦のあった月だけを返すので、12か月ぶんに広げて 0 戦の月を埋める。
 */

export type YearMonthlyRow = {
  // 1〜12
  month: number;
  totalMatches: number;
  wins: number;
  losses: number;
  winRate: number;
};

export type YearMonthlySummary = {
  rows: YearMonthlyRow[];
  // いちばん対戦した月。同じ数なら早い月。1戦も無ければ null
  peak: YearMonthlyRow | null;
  // 対戦のあった月の数
  activeMonths: number;
  // 勝率がいちばん高い月。対戦の少ない月の 100% を拾わないよう、MIN_MATCHES_FOR_BEST_RATE 戦以上の
  // 月から選ぶ(該当が無ければ null)。同じ勝率なら対戦の多い月
  bestRate: YearMonthlyRow | null;
};

// 勝率がいちばん高い月の候補にする最低の対戦数
export const MIN_MATCHES_FOR_BEST_RATE = 5;

/*
 * 「月ごとの対戦数」のカードを出す最低の、対戦した月の数。
 *
 * 1〜2か月しか対戦していない年は、棒が1〜2本だけの面になって「1年の流れ」にならない。
 * 2026年に対戦を記録した人の半分は対戦した月が1か月だけで(7月以降に始めた人が大半。
 * 2026-12-23 の本番の集計)、そのままだと半分の人に棒1本のカードが出る。
 */
export const MIN_ACTIVE_MONTHS_FOR_CARD = 3;

export function shouldShowMonthlyCard(monthly: YearMonthlySummary | null | undefined): boolean {
  return !!monthly?.peak && monthly.activeMonths >= MIN_ACTIVE_MONTHS_FOR_CARD;
}

export function buildYearMonthly(
  year: string,
  history: UserStatMonthlyType[],
): YearMonthlySummary {
  const byMonth = new Map(history.map((row) => [row.year_month, row]));

  const rows = monthsOfYear(year).map((yearMonth, index): YearMonthlyRow => {
    const row = byMonth.get(yearMonth);
    return {
      month: index + 1,
      totalMatches: row?.total_matches ?? 0,
      wins: row?.wins ?? 0,
      losses: row?.losses ?? 0,
      winRate: row?.win_rate ?? 0,
    };
  });

  let peak: YearMonthlyRow | null = null;
  let bestRate: YearMonthlyRow | null = null;
  let activeMonths = 0;

  for (const row of rows) {
    if (row.totalMatches <= 0) continue;
    activeMonths++;
    if (!peak || row.totalMatches > peak.totalMatches) peak = row;
    if (row.totalMatches < MIN_MATCHES_FOR_BEST_RATE) continue;
    if (
      !bestRate ||
      row.winRate > bestRate.winRate ||
      (row.winRate === bestRate.winRate && row.totalMatches > bestRate.totalMatches)
    ) {
      bestRate = row;
    }
  }

  return { rows, peak, activeMonths, bestRate };
}
