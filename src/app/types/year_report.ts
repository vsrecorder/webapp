// 年のバトルレポート(/users/report/years/[year])だけが使う材料。
// BFF(/api/users/[id]/report/year)が上流の記録・対戦・イベント・デッキから組み立てて返す。

// 「思い出の大会」の1件。選び方は utils/yearHighlights
export type YearMemorableEventType = {
  record_id: string;
  // 開催日(JST の暦日 "YYYY-MM-DD")
  event_date: string;
  // 大会名(公式イベントは店舗名の接頭辞などを落としたもの)
  title: string;
  // 種類の名前(シティリーグ・ジムバトル・Tonamel・自由形式 など)
  type_label: string;
  // 会場(公式イベントの主催店舗名。無ければ会場名)。分からなければ空文字
  venue_label: string;
  // 公式イベントのアイコン(外部 CDN の URL)。Tonamel・自由形式は null
  icon_url: string | null;
  // 大型大会の本戦・シティリーグ(大会スタンプの★と同じ判定)
  star: boolean;
  wins: number;
  losses: number;
  draws: number;
  // 記録に付けた大会順位のタグ(優勝・ベスト4 など)。付けていなければ null
  placement: { name: string; color: string; text_color: string } | null;
};

// 「今年のデッキ」に出すデッキのレシピ(公式のデッキ画像を引くためのデッキコード)
export type YearDeckListType = {
  deck_id: string;
  // そのデッキでいちばん多く対戦したバージョンのデッキコード(無ければ最新のバージョン)
  code: string;
};

export type YearReportExtrasType = {
  year: string;
  // 格と結果の順に最大3件
  events: YearMemorableEventType[];
  // その年に多く使ったデッキ(最大3つ)のうち、デッキコードが引けたもの
  deck_lists: YearDeckListType[];
  // 入賞も全勝も無ければ null(作る前の BFF の応答には項目ごと無い)
  trophies?: YearTrophiesType | null;
};

// 「入賞のまとめ」の1行(順位ごとの回数)
export type YearPlacementCountType = {
  // 大会順位のプリセットの並びでの位置(0 が優勝)
  rank: number;
  name: string;
  color: string;
  text_color: string;
  count: number;
};

// 「入賞のまとめ」。数え方は utils/yearTrophies
export type YearTrophiesType = {
  // 回数が1回以上の順位を、上の順位から
  placements: YearPlacementCountType[];
  // 入賞の合計(placements の count の和)
  total: number;
  // 全勝した大会の数(3戦以上を全部勝った記録)
  perfect_events: number;
  // total のうち、連携したプレイヤーIDのシティリーグ公式結果から数えたもの
  official_cityleague: number;
};
