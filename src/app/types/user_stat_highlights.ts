// 暦年の「いちばん」(GET /api/v1beta/users/{id}/stats/highlights)。年のバトルレポートが使う

export type UserStatWinStreakType = {
  count: number;
  // 連勝の最初と最後の対戦の日(YYYY-MM-DD)
  from_date: string;
  to_date: string;
};

export type UserStatBusiestDayType = {
  date: string;
  total_matches: number;
  wins: number;
  losses: number;
};

export type UserStatHighlightsType = {
  user_id: string;
  year?: string;
  exclude_default_matches?: boolean;
  // 勝ちが1つも無ければ null
  longest_win_streak: UserStatWinStreakType | null;
  // 対戦が1つも無ければ null
  busiest_day: UserStatBusiestDayType | null;
};
