/*
 * 記録一覧(/records)の絞り込みの条件。
 *
 * 条件はページの URL に持たせる(戻る・再読み込みで条件が残り、サーバ描画の1ページ目にも
 * そのまま効く)。ページの URL と BFF(/api/records)は同じキーで受け、上流(GET /api/v1beta/records)
 * へは toUpstreamRecordFilterQuery で上流のキーに直して渡す。
 *
 * サーバ・クライアントの両方から使う純粋関数だけを置く。
 */

import { FALLBACK_REGULATIONS } from "@app/types/regulation";
import { daysInMonth, isValidYearMonth, yearMonthLabel } from "@app/utils/yearMonth";

export type RecordListFilter = {
  // 期間。month(年月 "YYYY-MM")・year(年 "YYYY")・env(対戦環境の ID)・season(シーズン "2026")・
  // mark(レギュレーションマーク = スタンダードレギュレーションの ID "HIJ")のどれか1つだけ
  month: string;
  year: string;
  env: string;
  season: string;
  mark: string;
  // 記録のレギュレーション(regulations.id。スタンダード・エクストラ・殿堂・その他)。空文字なら絞らない
  reg: string;
  // 使用デッキの状態("inuse" 利用中 / "archived" アーカイブ済み)。deck が空なら、その側のすべてのデッキで絞る。
  // deck を選んでいるときも、そのデッキの側を入れておく(シートを開いたときに出す側を決める)
  decks: string;
  // 使用デッキの ID
  deck: string;
  // 記録に付いているタグの ID。複数はカンマ区切り(選んだ順。recordListTagIds で配列にする)。
  // 大会順位のタグどうしは「いずれか」、それ以外は「すべて」が付いた記録に当たる(上流が判定する)
  tag: string;
  // 公式イベントの種別(official_events.type_id)。空文字なら絞らない
  type: string;
  // キーワード(空白区切りの語をすべて含む記録)
  q: string;
  // 戦績の集計に含めるかどうか("included" 集計対象 / "excluded" 集計対象外)。空文字なら絞らない。
  // 集計対象外は記録ごと外した記録(record.ignore_stats_flg。記録カードの「集計対象外」と同じ)。
  // 一部の対戦だけ外した記録は、記録としては集計に入るので集計対象の側に入る(上流が判定する)
  stats: string;
};

export const EMPTY_RECORD_LIST_FILTER: RecordListFilter = {
  month: "",
  year: "",
  env: "",
  season: "",
  mark: "",
  reg: "",
  decks: "",
  deck: "",
  tag: "",
  type: "",
  q: "",
  stats: "",
};

// URL・BFF のキー。並びは URL に書き出す順
export const RECORD_LIST_FILTER_KEYS = ["month", "year", "env", "season", "mark", "reg", "decks", "deck", "tag", "type", "q", "stats"] as const;

// 上流と同じ上限(core の entity.RecordListKeywordMaxLength・RecordListKeywordMaxWords)。
// 超えると上流が 400 を返すので、入力欄でも同じ上限で止める
export const RECORD_LIST_KEYWORD_MAX_LENGTH = 100;
export const RECORD_LIST_KEYWORD_MAX_WORDS = 5;
// 使用デッキの状態。値は上流の deck_status と同じ
export const RECORD_LIST_DECK_STATUSES = ["inuse", "archived"] as const;
export type RecordListDeckStatus = (typeof RECORD_LIST_DECK_STATUSES)[number];

// 戦績の集計に含めるかどうか。値は上流の stats_status と同じ(core の entity.RecordListStatsStatus*)
export const RECORD_LIST_STATS_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "included", label: "集計対象" },
  { value: "excluded", label: "集計対象外" },
];

// 上流と同じ上限(core の entity.RecordListTagMaxCount)
export const RECORD_LIST_TAG_MAX_COUNT = 10;

/*
 * 記録のレギュレーション。値は regulations.id、名前は記録のカードのチップと同じ(types/regulation)。
 */
export const RECORD_LIST_REGULATION_OPTIONS: ReadonlyArray<{ value: string; label: string }> =
  FALLBACK_REGULATIONS.map((regulation) => ({ value: String(regulation.id), label: regulation.name }));

/*
 * 公式イベントの種別。値は official_events.type_id、名前は公式サイトの種別名
 * (core の MCP の event_category と同じ表)。表示はこの並びで出す。
 */
export const OFFICIAL_EVENT_TYPE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "1", label: "大型大会" },
  { value: "2", label: "シティリーグ" },
  { value: "3", label: "トレーナーズリーグ" },
  { value: "4", label: "ジムイベント" },
  { value: "6", label: "オーガナイザーイベント" },
  { value: "7", label: "その他" },
];

// ULID(デッキ・タグの ID)。Crockford の Base32 で 26 文字
const ULID_PATTERN = /^[0-9A-HJKMNP-TV-Z]{26}$/;
// 対戦環境の ID(m7・m6a・sv9 など)
const ENVIRONMENT_ID_PATTERN = /^[a-z0-9]{1,8}$/;
// 年(0 年は上流の PostgreSQL の DATE が扱えない)。シーズン(championship_series.id から "series_" を
// 除いた年)も同じ形
const YEAR_PATTERN = /^(?!0000)[0-9]{4}$/;
// スタンダードレギュレーションの ID(HIJ・GHIJ など。上流の列は 9 文字まで)
const MARK_ID_PATTERN = /^[A-Za-z0-9]{1,9}$/;

/*
 * 区切りの空白。上流(Go の strings.Fields = unicode.IsSpace)とそろえる。
 * JS の \s は U+0085(NEL)を含まず U+FEFF を含むので使わない。\s のままだと、NEL の入った語を
 * こちらは1語、上流は複数語と数え、語数の上限を挟んで上流だけが 400 を返していた。
 */
const KEYWORD_SEPARATOR = /[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/u;

// 空白(全角を含む)で区切った語。上流の strings.Fields と同じく、空の語と重複は除く
export function splitRecordListKeywords(q: string): string[] {
  const words: string[] = [];
  for (const word of q.split(KEYWORD_SEPARATOR)) {
    if (word && !words.includes(word)) words.push(word);
  }
  return words;
}

// キーワードが上流の上限に収まっているか
export function isValidRecordListKeyword(q: string): boolean {
  return (
    // NUL は上流が受け付けない(400)
    !q.includes("\u0000") &&
    Array.from(q).length <= RECORD_LIST_KEYWORD_MAX_LENGTH &&
    splitRecordListKeywords(q).length <= RECORD_LIST_KEYWORD_MAX_WORDS
  );
}

// 条件のタグを配列にする(空の要素は除く)
export function recordListTagIds(filter: Pick<RecordListFilter, "tag">): string[] {
  return filter.tag.split(",").filter(Boolean);
}

// タグの配列を条件の形(カンマ区切り)にする
export function joinRecordListTagIds(ids: readonly string[]): string {
  return ids.join(",");
}

// 期間の条件(どれか1つだけ)。記録一覧と、デッキ一覧の「使った期間」(utils/deckListFilter)が同じ形で持つ
export type ListFilterPeriod = Pick<RecordListFilter, "month" | "year" | "env" | "season" | "mark">;

export const EMPTY_LIST_FILTER_PERIOD: ListFilterPeriod = { month: "", year: "", env: "", season: "", mark: "" };

/*
 * 期間の条件を検査する。形の合わない値は捨て、複数あれば month・year・env・season・mark の順に先のものを採る。
 * 渡す値は、前後の空白を落としたもの(parseRecordListFilter の read)。
 */
export function parseListFilterPeriod(raw: ListFilterPeriod): ListFilterPeriod {
  // 0 年は上流(PostgreSQL の DATE)が扱えず 400 になる
  const validMonth = isValidYearMonth(raw.month) && !raw.month.startsWith("0000") ? raw.month : "";

  const validYear = !validMonth && YEAR_PATTERN.test(raw.year) ? raw.year : "";
  const validEnv = !validMonth && !validYear && ENVIRONMENT_ID_PATTERN.test(raw.env) ? raw.env : "";
  const validSeason = !validMonth && !validYear && !validEnv && YEAR_PATTERN.test(raw.season) ? raw.season : "";
  const validMark =
    !validMonth && !validYear && !validEnv && !validSeason && MARK_ID_PATTERN.test(raw.mark) ? raw.mark : "";

  return { month: validMonth, year: validYear, env: validEnv, season: validSeason, mark: validMark };
}

// 期間の条件が1つでも入っているか
export function hasListFilterPeriod(period: ListFilterPeriod): boolean {
  return Boolean(period.month || period.year || period.env || period.season || period.mark);
}

// タグの条件(カンマ区切りの ID)を検査する。形の合わない ID と重複は捨て、上限を超えたぶんは落とす(全体は捨てない)
export function parseListFilterTag(tag: string): string {
  return joinRecordListTagIds(
    [...new Set(tag.split(",").filter((id) => ULID_PATTERN.test(id)))].slice(0, RECORD_LIST_TAG_MAX_COUNT),
  );
}

/*
 * URL(または BFF のクエリ)から条件を読む。形の合わない値は黙って捨てる(URL は手で書き換えられるので、
 * 壊れた値でページごと失敗させない)。期間が複数あれば month・year・env・season・mark の順に先のものを採る。
 */
export function parseRecordListFilter(get: (key: string) => string | null | undefined): RecordListFilter {
  // 前後の空白は上流と同じ区切りの集合で落とす(String.prototype.trim は NEL を落とさない)
  const read = (key: string) => splitRecordListKeywords(get(key) ?? "").join(" ");

  const month = read("month");
  const year = read("year");
  const env = read("env");
  const season = read("season");
  const mark = read("mark");
  const reg = read("reg");
  const decks = read("decks");
  const deck = read("deck");
  const tag = read("tag");
  const type = read("type");
  const q = read("q");
  const stats = read("stats");

  return {
    ...parseListFilterPeriod({ month, year, env, season, mark }),
    reg: RECORD_LIST_REGULATION_OPTIONS.some((option) => option.value === reg) ? reg : "",
    decks: (RECORD_LIST_DECK_STATUSES as readonly string[]).includes(decks) ? decks : "",
    deck: ULID_PATTERN.test(deck) ? deck : "",
    tag: parseListFilterTag(tag),
    type: OFFICIAL_EVENT_TYPE_OPTIONS.some((option) => option.value === type) ? type : "",
    q: isValidRecordListKeyword(q) ? q : "",
    stats: RECORD_LIST_STATS_OPTIONS.some((option) => option.value === stats) ? stats : "",
  };
}

// Next のページの searchParams(値が配列のこともある)から読む
export function parseRecordListFilterFromSearchParams(
  params: Record<string, string | string[] | undefined>,
): RecordListFilter {
  return parseRecordListFilter((key) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  });
}

// 条件を URL のクエリにする(空の条件は書かない)
export function recordListFilterToSearchParams(filter: RecordListFilter): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of RECORD_LIST_FILTER_KEYS) {
    if (filter[key]) params.set(key, filter[key]);
  }
  return params;
}

// 条件を1つの文字列にする。同じ条件なら同じ文字列(一覧の作り直しの key や、比較に使う)
export function recordListFilterKey(filter: RecordListFilter): string {
  return recordListFilterToSearchParams(filter).toString();
}

export function isRecordListFilterEmpty(filter: RecordListFilter): boolean {
  return recordListFilterKey(filter) === "";
}

// 効いている条件の数(絞り込みボタンのバッジ)。期間はどの選び方でも1つ、タグは1つずつ数える
// (バーのチップの数と同じ)
export function countRecordListFilter(filter: RecordListFilter): number {
  return (
    [filter.month || filter.year || filter.env || filter.season || filter.mark, filter.reg, filter.deck || filter.decks, filter.type, filter.q, filter.stats].filter(Boolean).length +
    recordListTagIds(filter).length
  );
}

/*
 * 上流(GET /api/v1beta/records)へ渡す絞り込みのクエリ。
 *
 * 年月はその月の初日〜末日、年はその年の 1/1〜12/31 にする。対戦環境は日付に直さず ID のまま渡す。上流が環境別の成績と
 * 同じ範囲(いまの環境は終了日で区切らない・開催日と環境がずれる公式イベントの例外)に解決する。
 * こちらで環境の期間の暦日に直すと、レポートの数字と一覧の件数が食い違う。
 * シーズン・レギュレーションマークも ID のまま渡し、上流が統計と同じ期間に解決する。
 * 期間は1つだけ渡す(parseRecordListFilter が1つに絞っているが、念のためここでも先のものだけにする)。
 */
export function toUpstreamRecordFilterQuery(filter: RecordListFilter): Record<string, string> {
  return {
    ...toUpstreamPeriodQuery(filter),
    regulation_id: filter.reg,
    // デッキを選んでいれば deck_id だけで絞る(デッキの状態が後から変わっても当たるように)
    deck_status: filter.deck ? "" : filter.decks,
    keyword: filter.q,
    tag_id: filter.tag,
    official_type_id: filter.type,
    stats_status: filter.stats,
  };
}

// 期間の条件を、上流の期間のクエリ(記録一覧と、デッキ一覧の「使った期間」で共通)にする
export function toUpstreamPeriodQuery(period: ListFilterPeriod): Record<string, string> {
  let fromDate = "";
  let toDate = "";

  if (period.month) {
    fromDate = `${period.month}-01`;
    toDate = `${period.month}-${String(daysInMonth(period.month)).padStart(2, "0")}`;
  } else if (period.year) {
    fromDate = `${period.year}-01-01`;
    toDate = `${period.year}-12-31`;
  }

  // 日付の期間(年月・年)があれば、ほかの期間は渡さない
  const byDate = fromDate !== "";

  return {
    from_date: fromDate,
    to_date: toDate,
    environment_id: byDate ? "" : period.env,
    season: byDate || period.env ? "" : period.season,
    standard_regulation_id: byDate || period.env || period.season ? "" : period.mark,
  };
}

// 選択肢に無い(まだ始まっていない・一覧を取れていない)対戦環境の表示
export function recordListEnvironmentFallbackLabel(env: string): string {
  return `対戦環境(${env})`;
}

// シーズンの表示("シーズン2026")。チップに使う(正式名「チャンピオンシップシリーズ2026」は長く、
// バーのチップの幅で年が切れるため)
export function recordListSeasonLabel(season: string): string {
  return `シーズン${season}`;
}

// 選択肢に無い(一覧を取れていない)レギュレーションマークの表示
export function recordListMarkFallbackLabel(mark: string): string {
  return `レギュレーションマーク(${mark})`;
}

// 使用デッキの状態の表示。チップと「すべてのデッキ」の選択肢に使う
export function recordListDeckStatusLabel(decks: string): string {
  if (decks === "inuse") return "利用中のデッキ";
  if (decks === "archived") return "アーカイブ済みのデッキ";
  return "";
}

export function recordListRegulationLabel(reg: string): string {
  return RECORD_LIST_REGULATION_OPTIONS.find((option) => option.value === reg)?.label ?? "";
}

// 年の表示("2026年")。チップと選択肢に使う
export function recordListYearLabel(year: string): string {
  return `${year}年`;
}

// 年月の表示("2026年11月")。チップに使う
export function recordListMonthLabel(month: string): string {
  return yearMonthLabel(month);
}

// 戦績の集計の表示。チップに使う
export function recordListStatsLabel(stats: string): string {
  if (stats === "included") return "集計対象の記録";
  if (stats === "excluded") return "集計対象外の記録";
  return "";
}

export function officialEventTypeLabel(type: string): string {
  return OFFICIAL_EVENT_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? "";
}
