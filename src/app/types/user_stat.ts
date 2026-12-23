export type UserStatType = {
  user_id: string;
  // 週(月曜始まり)で絞ったときだけ入る。値は週内の指定日 "YYYY-MM-DD"
  week?: string;
  year_month: string;
  // 暦年(YYYY)で絞ったときだけ入る。上流が古い(year を知らない)と届かず、そのときの数字は
  // 年のものではない(期間の指定なしとして当月が返る)ので、年のレポートはこれで確かめる
  year?: string;
  environment_id: string;
  season: string;
  regulation_id: string;
  // この数字が不戦勝・不戦敗を外して集計されたものか(utils/excludeDefaultMatches)。
  // 上流が古い間は届かないので任意にしてある
  exclude_default_matches?: boolean;
  total_records: number;
  official_event_count: number;
  tonamel_event_count: number;
  unofficial_event_count: number;
  total_matches: number;
  wins: number;
  losses: number;
  win_rate: number;
  // 参加した公式イベントを (種別, タイトル) ごとに数えた内訳。合計は official_event_count と一致する。
  // 種類(ジムバトル・シティリーグ等)への振り分けは utils/eventStamps が行う。
  // 上流が古い間は届かないので任意にしてある(欠けていれば「内訳なし」と読む)
  official_event_types?: OfficialEventTypeCountType[];
};

export type OfficialEventTypeCountType = {
  type_id: number;
  title: string;
  count: number;
};
