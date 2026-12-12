/*
 * 記録一覧(/records)の絞り込みの条件。
 *
 * 条件はページの URL に持たせる(戻る・再読み込みで条件が残り、サーバ描画の1ページ目にも
 * そのまま効く)。ページの URL と BFF(/api/records)は同じキーで受け、上流(GET /api/v1beta/records)
 * へは toUpstreamRecordFilterQuery で上流のキーに直して渡す。
 *
 * サーバ・クライアントの両方から使う純粋関数だけを置く。
 */

import { daysInMonth, isValidYearMonth, yearMonthLabel } from "@app/utils/yearMonth";

export type RecordListFilter = {
  // 期間。month(年月 "YYYY-MM")と env(対戦環境の ID)はどちらか一方だけ
  month: string;
  env: string;
  // 使用デッキの ID
  deck: string;
  // 記録に付いているタグの ID。複数はカンマ区切り(選んだ順。recordListTagIds で配列にする)。
  // 大会順位のタグどうしは「いずれか」、それ以外は「すべて」が付いた記録に当たる(上流が判定する)
  tag: string;
  // 公式イベントの種別(official_events.type_id)。空文字なら絞らない
  type: string;
  // キーワード(空白区切りの語をすべて含む記録)
  q: string;
};

export const EMPTY_RECORD_LIST_FILTER: RecordListFilter = {
  month: "",
  env: "",
  deck: "",
  tag: "",
  type: "",
  q: "",
};

// URL・BFF のキー。並びは URL に書き出す順
export const RECORD_LIST_FILTER_KEYS = ["month", "env", "deck", "tag", "type", "q"] as const;

// 上流と同じ上限(core の entity.RecordListKeywordMaxLength・RecordListKeywordMaxWords)。
// 超えると上流が 400 を返すので、入力欄でも同じ上限で止める
export const RECORD_LIST_KEYWORD_MAX_LENGTH = 100;
export const RECORD_LIST_KEYWORD_MAX_WORDS = 5;
// 上流と同じ上限(core の entity.RecordListTagMaxCount)
export const RECORD_LIST_TAG_MAX_COUNT = 10;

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

/*
 * URL(または BFF のクエリ)から条件を読む。形の合わない値は黙って捨てる(URL は手で書き換えられるので、
 * 壊れた値でページごと失敗させない)。month と env が両方あれば month を採る。
 */
export function parseRecordListFilter(get: (key: string) => string | null | undefined): RecordListFilter {
  // 前後の空白は上流と同じ区切りの集合で落とす(String.prototype.trim は NEL を落とさない)
  const read = (key: string) => splitRecordListKeywords(get(key) ?? "").join(" ");

  const month = read("month");
  const env = read("env");
  const deck = read("deck");
  const tag = read("tag");
  const type = read("type");
  const q = read("q");

  // 0 年は上流(PostgreSQL の DATE)が扱えず 400 になる
  const validMonth = isValidYearMonth(month) && !month.startsWith("0000") ? month : "";

  return {
    month: validMonth,
    env: !validMonth && ENVIRONMENT_ID_PATTERN.test(env) ? env : "",
    deck: ULID_PATTERN.test(deck) ? deck : "",
    // 形の合わない ID と重複は捨て、上限を超えたぶんは落とす(全体は捨てない)
    tag: joinRecordListTagIds(
      [...new Set(tag.split(",").filter((id) => ULID_PATTERN.test(id)))].slice(0, RECORD_LIST_TAG_MAX_COUNT),
    ),
    type: OFFICIAL_EVENT_TYPE_OPTIONS.some((option) => option.value === type) ? type : "",
    q: isValidRecordListKeyword(q) ? q : "",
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

// 効いている条件の数(絞り込みボタンのバッジ)。期間は年月・環境のどちらでも1つ、タグは1つずつ数える
// (バーのチップの数と同じ)
export function countRecordListFilter(filter: RecordListFilter): number {
  return (
    [filter.month || filter.env, filter.deck, filter.type, filter.q].filter(Boolean).length +
    recordListTagIds(filter).length
  );
}

/*
 * 上流(GET /api/v1beta/records)へ渡す絞り込みのクエリ。
 *
 * 年月はその月の初日〜末日にする。対戦環境は日付に直さず ID のまま渡す。上流が環境別の成績と
 * 同じ範囲(いまの環境は終了日で区切らない・開催日と環境がずれる公式イベントの例外)に解決する。
 * こちらで環境の期間の暦日に直すと、レポートの数字と一覧の件数が食い違う。
 */
export function toUpstreamRecordFilterQuery(filter: RecordListFilter): Record<string, string> {
  let fromDate = "";
  let toDate = "";

  if (filter.month) {
    fromDate = `${filter.month}-01`;
    toDate = `${filter.month}-${String(daysInMonth(filter.month)).padStart(2, "0")}`;
  }

  return {
    from_date: fromDate,
    to_date: toDate,
    environment_id: filter.month ? "" : filter.env,
    keyword: filter.q,
    tag_id: filter.tag,
    official_type_id: filter.type,
  };
}

// 選択肢に無い(まだ始まっていない・一覧を取れていない)対戦環境の表示
export function recordListEnvironmentFallbackLabel(env: string): string {
  return `対戦環境(${env})`;
}

// 年月の表示("2026年11月")。チップに使う
export function recordListMonthLabel(month: string): string {
  return yearMonthLabel(month);
}

export function officialEventTypeLabel(type: string): string {
  return OFFICIAL_EVENT_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? "";
}
