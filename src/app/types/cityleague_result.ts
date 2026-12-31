export type Result = {
  player_id: string;
  player_name: string;
  rank: number;
  point: number;
  deck_code: string;
};

// 入賞カード(CityleagueResultCard)が表示に使うフィールドだけを抜き出したもの。
// point は使わないため、point を持たない大型大会の入賞(ChampionsleagueResult)も
// そのまま同じカードで描画できる。
export type ResultCardEntry = Omit<Result, "point">;

export type CityleagueResultType = {
  cityleague_schedule_id: string;
  official_event_id: number;
  league_type: number;
  date: Date;
  event_detail_result_url: string;
  results: Result[];
  /*
   * results から落とした入賞(9位以下)の人数と、そのうちデッキコードのある人数。
   * 一覧の1ページ目だけに付く(utils/cityleagueListServer)。無ければ results が全員ぶん
   */
  unlisted?: { count: number; deck_code_count: number };
};

export type CityleagueResultGetResponseType = {
  league_type: number;
  from_date: Date;
  to_date: Date;
  count: number;
  event_results: CityleagueResultType[];
};

// 入賞者を含まない、イベント単位の軽量な応答（/cityleague_results/events）
export type CityleagueResultEventType = {
  official_event_id: number;
  league_type: number;
  date: Date;
  // 会場。同じ日・同じリーグの先頭の2件にだけ付く
  shop_name?: string;
  prefecture_name?: string;
};

// 一覧・ハブで各イベントの優勝者をひと言で示すための要約
export type CityleagueWinnerType = {
  playerName: string;
  // 優勝デッキの呼び名(個別ページと同じ deckDisplayName)。デッキの内訳も分類も取れなかったときは空
  deckName: string;
};

// GET /api/v1beta/cityleague_results/winners の1件。期間内(from_date・to_date)か、並べたイベント(official_event_ids)の
// 優勝者(1位)だけが返る
export type CityleagueResultWinnerType = {
  official_event_id: number;
  cityleague_schedule_id: string;
  // 名前の取り込みが遅れている選手は空文字
  player_name: string;
  deck_code: string;
};

export type CityleagueResultGetWinnersResponseType = {
  count: number;
  winners: CityleagueResultWinnerType[];
};

export type CityleagueResultGetEventsResponseType = {
  count: number;
  events: CityleagueResultEventType[];
};
