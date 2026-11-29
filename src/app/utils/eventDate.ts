import { isOfficialEventDateKey } from "@app/utils/officialEventList";

type YearMonthDay = { year: number; month: number; day: number };

/**
 * 開催日(CalendarDate など)を "YYYY-MM-DD" にする。
 * 年は 0 埋めしない(打ち直し途中の 202 年は "202-11-24" になり、下の判定で弾かれる)。
 */
export function calendarDateToYmd(date: YearMonthDay): string {
  const mm = String(date.month).padStart(2, "0");
  const dd = String(date.day).padStart(2, "0");
  return `${date.year}-${mm}-${dd}`;
}

/*
 * 記録に載せてよい開催日か。
 *
 * 開催日の入力欄は、年を1桁ずつ打ち直している途中でも値を渡してくる(2026 → 202 → 20 → 2)。
 * そのまま記録を作ると、"202-11-24T00:00:00Z" のような日時を送ることになり、上流(core-apiserver)は
 * 4 桁の年しか読めないので 400 を返す(画面には「記録の作成に失敗しました HTTP error: 400」と出る)。
 * 送る前に作成・変更のボタンを押せなくしておく。
 *
 * 判定は公式イベントを引いてよい開催日(utils/officialEventList の isOfficialEventDateKey)と同じ:
 * 4 桁の年で 2000〜2100 年、実在する日付。
 */
export function isRecordableEventDate(date: YearMonthDay): boolean {
  return isOfficialEventDateKey(calendarDateToYmd(date));
}
