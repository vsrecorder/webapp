import { CalendarDate } from "@internationalized/date";
import { describe, expect, it } from "vitest";

import { isRecordableEventDate } from "@app/utils/eventDate";

describe("isRecordableEventDate", () => {
  it("ふつうの開催日は記録できる", () => {
    expect(isRecordableEventDate(new CalendarDate(2026, 11, 24))).toBe(true);
    expect(isRecordableEventDate(new CalendarDate(2026, 1, 1))).toBe(true);
  });

  it("年を打ち直している途中(3 桁以下)は記録できない", () => {
    expect(isRecordableEventDate(new CalendarDate(202, 11, 24))).toBe(false);
    expect(isRecordableEventDate(new CalendarDate(20, 11, 24))).toBe(false);
    expect(isRecordableEventDate(new CalendarDate(2, 11, 24))).toBe(false);
  });

  it("扱う年の範囲(2000〜2100 年)の外は記録できない", () => {
    expect(isRecordableEventDate(new CalendarDate(1999, 12, 31))).toBe(false);
    expect(isRecordableEventDate(new CalendarDate(2101, 1, 1))).toBe(false);
  });

  it("実在しない日付は記録できない(CalendarDate を介さない値)", () => {
    expect(isRecordableEventDate({ year: 2026, month: 2, day: 30 })).toBe(false);
  });
});
