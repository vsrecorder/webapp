import { OfficialEventType } from "@app/types/official_event";
import { DECK_ARCHETYPE_FIRST_DATE } from "@app/utils/deckArchetype";
import { toJSTDateString } from "@app/utils/date";
import { spriteIdFromUrl } from "@app/utils/similarDecks";

/*
 * 年ごとのシティリーグのまとめ(/cityleague_results/years/2026)。
 *
 * 年末年始は、環境を振り返る記事や動画が増える。書き手が出典にできる「1 年ぶんの数字」のページを
 * 置く(被リンクを増やす施策の 2 つ目。引用の条件と出典の書き方は utils/citation)。
 *
 * 数字の出どころは 2 つ。
 * - 大会数(月別・都道府県別・リーグ別): 結果が掲載された大会(公式の予定 ∩ 結果あり)
 * - デッキ(優勝回数・入賞数): バトラボ(vslab)の分類。分類があるのは 2026-09-26 以降で、
 *   バトラボの既定どおりオープンリーグだけを数える
 */

// このページを出す最初の年。それより前の年は、デッキの分類が 1 日も無いので出さない
export const CITYLEAGUE_YEAR_REVIEW_FIRST_YEAR = 2026;

export function cityleagueYearReviewPath(year: number): string {
  return `/cityleague_results/years/${year}`;
}

// URL の年。4 桁の数字で、最初の年から今年(日本時間)までだけを受ける
export function parseYearParam(value: string, today: string): number | null {
  if (!/^\d{4}$/.test(value)) return null;

  const year = Number(value);
  const thisYear = Number(today.slice(0, 4));

  return year >= CITYLEAGUE_YEAR_REVIEW_FIRST_YEAR && year <= thisYear ? year : null;
}

/*
 * フッターなど「いまの年のまとめ」へ送るリンクの年。
 * 1 月のあいだは前の年にする(年が明けた直後は大会がほとんど無く、読まれるのは前の年の振り返り)。
 */
export function cityleagueYearReviewDefaultYear(today: string): number {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));

  return Math.max(CITYLEAGUE_YEAR_REVIEW_FIRST_YEAR, month === 1 ? year - 1 : year);
}

// 上流の公式イベントの取得は期間が 186 日まで。四半期ごとに分けて取る
export function yearQuarters(year: number): { from: string; to: string }[] {
  return [
    { from: `${year}-01-01`, to: `${year}-03-31` },
    { from: `${year}-04-01`, to: `${year}-06-30` },
    { from: `${year}-07-01`, to: `${year}-09-30` },
    { from: `${year}-10-01`, to: `${year}-12-31` },
  ];
}

const LEAGUES = ["オープン", "ジュニア", "シニア"] as const;
export type YearLeagueTitle = (typeof LEAGUES)[number];

export type YearEventsSummary = {
  // 結果が掲載された大会の数(全リーグ)
  total: number;
  leagues: { title: YearLeagueTitle; count: number }[];
  // 1 月〜12 月。大会の無い月も 0 で入る
  months: { monthKey: string; month: number; count: number }[];
  // 大会数の多い順(同数は都道府県の番号順)。大会の無い都道府県は入らない
  prefectures: { id: number; name: string; count: number }[];
  // 開催した店舗の数
  shops: number;
  // 最初と最後の開催日("YYYY-MM-DD")。大会が無ければ空文字
  firstDate: string;
  lastDate: string;
};

// その年の大会を、月・都道府県・リーグごとに数える
export function summarizeYearEvents(
  year: number,
  events: Pick<
    OfficialEventType,
    "date" | "league_title" | "prefecture_id" | "prefecture_name" | "shop_id"
  >[],
): YearEventsSummary {
  const monthCounts = new Array<number>(12).fill(0);
  const leagueCounts = new Map<string, number>();
  const prefectures = new Map<number, { id: number; name: string; count: number }>();
  const shops = new Set<number>();
  let total = 0;
  let firstDate = "";
  let lastDate = "";

  for (const event of events) {
    const date = toJSTDateString(event.date);
    if (!date.startsWith(`${year}-`)) continue;

    total += 1;
    monthCounts[Number(date.slice(5, 7)) - 1] += 1;
    leagueCounts.set(event.league_title, (leagueCounts.get(event.league_title) ?? 0) + 1);
    if (event.shop_id) shops.add(event.shop_id);
    if (firstDate === "" || date < firstDate) firstDate = date;
    if (date > lastDate) lastDate = date;

    if (event.prefecture_id && event.prefecture_name) {
      const row = prefectures.get(event.prefecture_id) ?? {
        id: event.prefecture_id,
        name: event.prefecture_name,
        count: 0,
      };
      row.count += 1;
      prefectures.set(event.prefecture_id, row);
    }
  }

  return {
    total,
    leagues: LEAGUES.map((title) => ({ title, count: leagueCounts.get(title) ?? 0 })),
    months: monthCounts.map((count, index) => ({
      monthKey: `${year}-${String(index + 1).padStart(2, "0")}`,
      month: index + 1,
      count,
    })),
    prefectures: [...prefectures.values()].sort((a, b) => b.count - a.count || a.id - b.id),
    shops: shops.size,
    firstDate,
    lastDate,
  };
}

/*
 * その年のうち、デッキの分類がある期間。分類は 2026-09-26 から(utils/deckArchetype)。
 * 分類の無い年は null。
 */
export function yearDeckRange(year: number): { from: string; to: string } | null {
  const yearFrom = `${year}-01-01`;
  const yearTo = `${year}-12-31`;
  if (yearTo < DECK_ARCHETYPE_FIRST_DATE) return null;

  return { from: yearFrom < DECK_ARCHETYPE_FIRST_DATE ? DECK_ARCHETYPE_FIRST_DATE : yearFrom, to: yearTo };
}

// 期間に掛かる月を、その月の中の範囲つきで並べる(月ごとの優勝デッキを引くため)
export function monthsInRange(range: {
  from: string;
  to: string;
}): { monthKey: string; month: number; from: string; to: string }[] {
  const year = Number(range.from.slice(0, 4));
  const months = [];

  for (let month = Number(range.from.slice(5, 7)); month <= Number(range.to.slice(5, 7)); month++) {
    const monthKey = `${year}-${String(month).padStart(2, "0")}`;
    // 月の末日は、翌月 0 日として求める
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const monthFrom = `${monthKey}-01`;
    const monthTo = `${monthKey}-${String(lastDay).padStart(2, "0")}`;

    months.push({
      monthKey,
      month,
      from: monthFrom < range.from ? range.from : monthFrom,
      to: monthTo > range.to ? range.to : monthTo,
    });
  }

  return months;
}

export type YearDeckRow = {
  // バトラボのデッキ種類の ID(種類のページへのリンクに使う)
  id: string;
  name: string;
  // スプライトの図鑑 ID("0887" など)
  sprites: string[];
  // 優勝した大会の数
  wins: number;
  // ベスト16 までの入賞デッキの数
  decks: number;
};

export type YearDeckSummary = {
  // 集計した大会の数(オープンリーグ)
  events: number;
  // ベスト16 までの入賞デッキの数(デッキコードが公開されたもの)
  decks: number;
  // 集計に入った最初と最後の開催日
  firstDate: string;
  lastDate: string;
  // 優勝の多い順(同数は入賞の多い順、それも同じなら名前順)
  rows: YearDeckRow[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/*
 * バトラボのデッキ種類別の集計(/api/archetypes)から、このページに要る項目だけを抜く。
 * 形の違う応答・大会が 1 つも無い応答は null(その節を出さない)。
 */
export function parseYearDeckSummary(body: unknown): YearDeckSummary | null {
  if (!isRecord(body) || !Array.isArray(body.archetypes)) return null;

  const events = count(body.events);
  if (events === 0) return null;

  const rows: YearDeckRow[] = [];
  for (const row of body.archetypes) {
    if (!isRecord(row) || typeof row.id !== "string" || typeof row.name !== "string") continue;

    rows.push({
      id: row.id,
      name: row.name,
      sprites: (Array.isArray(row.spriteUrls) ? row.spriteUrls : [])
        .map((url) => (typeof url === "string" ? spriteIdFromUrl(url) : null))
        .filter((id): id is string => id !== null),
      wins: count(row.wins),
      decks: count(row.decks),
    });
  }

  rows.sort((a, b) => b.wins - a.wins || b.decks - a.decks || a.name.localeCompare(b.name, "ja"));

  const range = isRecord(body.rangeDays) ? body.rangeDays : {};

  return {
    events,
    decks: count(body.total),
    firstDate: typeof range.first === "string" ? range.first : "",
    lastDate: typeof range.last === "string" ? range.last : "",
    rows,
  };
}

// 割合を「34.0%」の形にする。分母が 0 のときは空文字
export function percentText(numerator: number, denominator: number): string {
  if (denominator <= 0) return "";

  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

// "2026-12-27" → "12月27日"
export function monthDayText(date: string): string {
  const [, month, day] = date.split("-").map(Number);

  return `${month}月${day}日`;
}

// 見出し(h1)
export function cityleagueYearReviewHeading(year: number): string {
  return `${year}年のシティリーグまとめ`;
}

// タブ・検索結果の題名
export function cityleagueYearReviewTitle(year: number): string {
  return `${year}年のシティリーグまとめ｜大会数・優勝デッキランキング`;
}

/*
 * ページの書き出しの文(説明文にも使う)。数字をそのまま文にして、引用しやすくする。
 * デッキの集計が無い(分類が無い・バトラボから取れなかった)ときは、大会数の文だけにする。
 */
export function cityleagueYearReviewLead(
  year: number,
  summary: YearEventsSummary,
  deck: YearDeckSummary | null,
): string[] {
  const lines = [
    `${year}年に結果が掲載されたシティリーグは、全国${summary.prefectures.length}都道府県で${summary.total.toLocaleString("ja-JP")}大会です（${monthDayText(summary.lastDate)}開催分まで）。`,
  ];

  const top = deck?.rows[0];
  if (deck && top && top.wins > 0) {
    lines.push(
      `デッキの分類がある${monthDayText(deck.firstDate)}以降のオープンリーグ${deck.events.toLocaleString("ja-JP")}大会では、${top.name}が${top.wins.toLocaleString("ja-JP")}回（${percentText(top.wins, deck.events)}）で最多優勝でした。`,
    );
  }

  return lines;
}
