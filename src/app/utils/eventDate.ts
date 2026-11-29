type YearMonthDay = { year: number; month: number; day: number };

/**
 * 開催日(CalendarDate など)を "YYYY-MM-DD" にする。
 * 年は 0 埋めしない(打ち直し途中の 202 年は "202-11-24" になる)。
 */
export function calendarDateToYmd(date: YearMonthDay): string {
  const mm = String(date.month).padStart(2, "0");
  const dd = String(date.day).padStart(2, "0");
  return `${date.year}-${mm}-${dd}`;
}
