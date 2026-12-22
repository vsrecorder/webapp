// 年のバトルレポート(/users/report/years/[year])で使う "YYYY" 形式の年のユーティリティ。
//
// 年の境界は JST で判定する(utils/yearMonth と同じ理由)。
// ここでの年は暦年(1月1日〜12月31日)で、チャンピオンシップシリーズ(season)とは別の区切り。

import { todayJSTDateString } from "@app/utils/date";

const YEAR_PATTERN = /^\d{4}$/;

// サービス開始より前の年は記録が無い。URL に手で入れた遠い年で上流を叩かせない
const OLDEST_REPORT_YEAR = 2000;

// JSTでの今年を "YYYY" で返す。
export function currentYear(): string {
  return todayJSTDateString().slice(0, 4);
}

// "YYYY" として妥当で、今年までの年かを返す。URLのパラメータを受け取る側で使う。
export function isValidReportYear(value: string): boolean {
  if (!YEAR_PATTERN.test(value)) return false;
  return Number(value) >= OLDEST_REPORT_YEAR && value <= currentYear();
}

// "2026" → "2026年"
export function yearLabel(year: string): string {
  return `${Number(year)}年`;
}

// "2026" → "2027"(負数で過去へ)
export function addYears(year: string, delta: number): string {
  return String(Number(year) + delta).padStart(4, "0");
}

// その年の12か月を "YYYY-MM" で1月から順に返す。
export function monthsOfYear(year: string): string[] {
  return Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`);
}

/*
 * 入口の一覧に出す年。新しい順。
 *
 * 今年は 12 月になってから出す。それより前は年のまとめとして読める量が無く、
 * 月や環境のレポートと役目が重なる。終わった年は、最初の記録の年まで出す。
 * 記録が1件も無い(oldestRecordDate が null)人には出さない。
 */
export function selectableReportYears(
  oldestRecordDate: string | null,
  today: string = todayJSTDateString(),
  max: number = 2,
): string[] {
  if (!oldestRecordDate) return [];

  const oldestYear = Number(oldestRecordDate.slice(0, 4));
  const thisYear = Number(today.slice(0, 4));
  const isDecember = today.slice(5, 7) === "12";
  if (!Number.isFinite(oldestYear) || !Number.isFinite(thisYear)) return [];

  const years: string[] = [];
  for (let year = isDecember ? thisYear : thisYear - 1; year >= oldestYear; year--) {
    years.push(String(year));
    if (years.length >= max) break;
  }
  return years;
}

/*
 * その年のレポートを、入口の一覧のいちばん上(今月のタイルより上)に大きく出す時期か。
 * その年の 12 月と、翌年の 1 月だけ。それを過ぎたら、ほかの期間と同じ並びの中に置く
 * (終わって何か月も経った年のまとめが、今月より上に居続けないように)。
 */
export function isFeaturedReportYear(year: string, today: string = todayJSTDateString()): boolean {
  const yearMonth = today.slice(0, 7);
  return yearMonth === `${year}-12` || yearMonth === `${addYears(year, 1)}-01`;
}
