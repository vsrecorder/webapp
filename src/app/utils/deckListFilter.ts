/*
 * デッキ一覧(/decks の「自分のデッキ」)の絞り込みの条件。
 *
 * 記録一覧(utils/recordListFilter)と同じ作り。条件はページの URL に持たせ(戻る・再読み込みで条件が残り、
 * サーバ描画の1ページ目にもそのまま効く)、ページの URL と BFF(/api/decks)は同じキーで受ける。
 * 上流(GET /api/v1beta/decks)へは toUpstreamDeckFilterQuery で上流のキーに直して渡す。
 * 利用中・アーカイブ済みの別は絞り込みの条件ではない(一覧の切り替え。条件は両方に共通で効く)。
 *
 * サーバ・クライアントの両方から使う純粋関数だけを置く。
 */

import {
  EMPTY_LIST_FILTER_PERIOD,
  ListFilterPeriod,
  hasListFilterPeriod,
  isValidRecordListKeyword,
  parseListFilterPeriod,
  parseListFilterTag,
  recordListEnvironmentFallbackLabel,
  recordListMarkFallbackLabel,
  recordListMonthLabel,
  recordListSeasonLabel,
  recordListTagIds,
  recordListYearLabel,
  splitRecordListKeywords,
  toUpstreamPeriodQuery,
} from "@app/utils/recordListFilter";

export type DeckListFilter = ListFilterPeriod & {
  /*
   * 記録で使ったかどうか("used" 使った / "unused" 使っていない)。空文字なら絞らない。
   * 本人の記録の使用デッキになっているデッキが「使った」。期間(month・year・env・season・mark のどれか1つ)が
   * あれば、その期間の記録だけで判定する(unused は「その期間に使っていないデッキ」)。
   * 期間はこの条件の一部で、usage が空なら期間も空(期間だけの指定は used として読む。parseDeckListFilter)。
   */
  usage: string;
  // デッキに付いているタグの ID。複数はカンマ区切り(選んだ順。recordListTagIds で配列にする)。
  // ACE SPEC のタグどうしは「いずれか」、それ以外は「すべて」が付いたデッキに当たる(上流が判定する)
  tag: string;
  // キーワード(空白区切りの語をすべて含むデッキ)。探す先はデッキ名・ポケモンの名前・バージョンのメモ・デッキコード
  q: string;
};

export const EMPTY_DECK_LIST_FILTER: DeckListFilter = {
  ...EMPTY_LIST_FILTER_PERIOD,
  usage: "",
  tag: "",
  q: "",
};

// URL・BFF のキー。並びは URL に書き出す順
export const DECK_LIST_FILTER_KEYS = ["usage", "month", "year", "env", "season", "mark", "tag", "q"] as const;

// 記録で使ったかどうか。値は上流の usage_status と同じ(core の entity.DeckListUsageStatus*)
export const DECK_LIST_USAGE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "used", label: "使ったデッキ" },
  { value: "unused", label: "使っていないデッキ" },
];

/*
 * URL(または BFF のクエリ)から条件を読む。形の合わない値は黙って捨てる(URL は手で書き換えられるので、
 * 壊れた値でページごと失敗させない)。期間が複数あれば month・year・env・season・mark の順に先のものを採る。
 * 期間だけがあって usage が無ければ「使った」として読む(期間は usage の一部)。
 */
export function parseDeckListFilter(get: (key: string) => string | null | undefined): DeckListFilter {
  // 前後の空白は上流と同じ区切りの集合で落とす(記録一覧と同じ)
  const read = (key: string) => splitRecordListKeywords(get(key) ?? "").join(" ");

  const period = parseListFilterPeriod({
    month: read("month"),
    year: read("year"),
    env: read("env"),
    season: read("season"),
    mark: read("mark"),
  });
  const usage = read("usage");
  const q = read("q");

  const validUsage = DECK_LIST_USAGE_OPTIONS.some((option) => option.value === usage) ? usage : "";

  return {
    ...period,
    usage: validUsage || (hasListFilterPeriod(period) ? "used" : ""),
    tag: parseListFilterTag(read("tag")),
    q: isValidRecordListKeyword(q) ? q : "",
  };
}

// Next のページの searchParams(値が配列のこともある)から読む
export function parseDeckListFilterFromSearchParams(
  params: Record<string, string | string[] | undefined>,
): DeckListFilter {
  return parseDeckListFilter((key) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  });
}

// 条件を URL のクエリにする(空の条件は書かない)
export function deckListFilterToSearchParams(filter: DeckListFilter): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of DECK_LIST_FILTER_KEYS) {
    if (filter[key]) params.set(key, filter[key]);
  }
  return params;
}

// 条件を1つの文字列にする。同じ条件なら同じ文字列(一覧の作り直しの key や、比較に使う)
export function deckListFilterKey(filter: DeckListFilter): string {
  return deckListFilterToSearchParams(filter).toString();
}

export function isDeckListFilterEmpty(filter: DeckListFilter): boolean {
  return deckListFilterKey(filter) === "";
}

// 効いている条件の数(絞り込みボタンのバッジ)。記録での使用は期間を含めて1つ、タグは1つずつ数える
// (バーのチップの数と同じ)
export function countDeckListFilter(filter: DeckListFilter): number {
  return [filter.usage, filter.q].filter(Boolean).length + recordListTagIds(filter).length;
}

/*
 * 上流(GET /api/v1beta/decks)へ渡す絞り込みのクエリ。
 *
 * 期間は記録一覧と同じ直し方(年月・年は日付の範囲、対戦環境・シーズン・レギュレーションマークは ID のまま。
 * 上流が統計と同じ範囲に解決する)。usage が空なら期間も渡さない。
 */
export function toUpstreamDeckFilterQuery(filter: DeckListFilter): Record<string, string> {
  return {
    ...toUpstreamPeriodQuery(filter.usage ? filter : EMPTY_LIST_FILTER_PERIOD),
    usage_status: filter.usage,
    tag_id: filter.tag,
    keyword: filter.q,
  };
}

// 上流のクエリを URL の文字列にする(空の値は書かない)。BFF とサーバ描画が同じ URL で取るために共有する
export function upstreamDeckFilterQueryString(filter: DeckListFilter): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(toUpstreamDeckFilterQuery(filter))) {
    if (value) params.set(key, value);
  }
  return params.toString();
}

/*
 * 「記録での使用」のチップの表示。期間があれば期間ごと1つにまとめる
 * ("2026年11月に使った" / "『ムニキスゼロ』で使っていない" / "記録で使った")。
 * 対戦環境・レギュレーションマークの名前は選択肢から引くので、呼び出し側が渡す
 * (取れていなければ、記録一覧のチップと同じ仮の表示にする)。
 */
export function deckListUsageLabel(
  filter: DeckListFilter,
  names: { env?: string; mark?: string } = {},
): string {
  if (!filter.usage) return "";

  const verb = filter.usage === "unused" ? "使っていない" : "使った";

  if (filter.month) return `${recordListMonthLabel(filter.month)}に${verb}`;
  if (filter.year) return `${recordListYearLabel(filter.year)}に${verb}`;
  if (filter.env) {
    return `${names.env ? `『${names.env}』` : recordListEnvironmentFallbackLabel(filter.env)}で${verb}`;
  }
  if (filter.season) return `${recordListSeasonLabel(filter.season)}に${verb}`;
  if (filter.mark) {
    return `${names.mark ? `『${names.mark}』` : recordListMarkFallbackLabel(filter.mark)}で${verb}`;
  }

  return `記録で${verb}`;
}
