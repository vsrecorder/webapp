import { describe, expect, it } from "vitest";

import {
  PAGE_REVISED_AT,
  keepLatest,
  sitemapLastModified,
  upcomingLastModified,
} from "@app/utils/sitemapLastModified";

describe("sitemapLastModified", () => {
  const revisedAt = "2026-12-27T21:33:00+09:00";

  it("ページの作りを変えた日より前の大会は、作りを変えた日", () => {
    expect(sitemapLastModified("2022-10-07T00:00:00+09:00", revisedAt).toISOString()).toBe(
      new Date(revisedAt).toISOString(),
    );
  });

  it("作りを変えた日より後の大会は、開催日", () => {
    expect(sitemapLastModified("2027-01-10T00:00:00+09:00", revisedAt).toISOString()).toBe(
      "2027-01-09T15:00:00.000Z",
    );
    expect(sitemapLastModified(new Date("2027-01-10T00:00:00+09:00"), revisedAt).toISOString()).toBe(
      "2027-01-09T15:00:00.000Z",
    );
  });

  it("中身の日付が無い・読めないときは、作りを変えた日", () => {
    expect(sitemapLastModified(undefined, revisedAt).toISOString()).toBe(
      new Date(revisedAt).toISOString(),
    );
    expect(sitemapLastModified("こわれた日付", revisedAt).toISOString()).toBe(
      new Date(revisedAt).toISOString(),
    );
  });
});

describe("upcomingLastModified(結果がまだ載っていない大会)", () => {
  const revisedAt = "2026-12-28T04:00:00+09:00";

  it("先の大会は、ページの作りを変えた日", () => {
    expect(upcomingLastModified("2027-01-09T00:00:00+09:00", revisedAt)).toEqual(
      new Date(revisedAt),
    );
  });

  // 結果が載ると更新日は開催日になる。それより新しい日付を先に載せると、更新日が過去へ戻る
  it("作りを変えた日より前に開かれた大会は、開催日の前日(結果が載ったときの更新日より古い)", () => {
    const lastModified = upcomingLastModified("2026-12-28T00:00:00+09:00", revisedAt);

    expect(lastModified).toEqual(new Date("2026-12-27T00:00:00+09:00"));
    expect(lastModified.getTime()).toBeLessThan(
      sitemapLastModified("2026-12-28T00:00:00+09:00", "2026-12-27T21:33:00+09:00").getTime(),
    );
  });

  it("開催日が読めなければ、作りを変えた日", () => {
    expect(upcomingLastModified("こわれた値", revisedAt)).toEqual(new Date(revisedAt));
  });
});

describe("PAGE_REVISED_AT", () => {
  it("どの種類も読める日時で、未来の日付ではない", () => {
    for (const value of Object.values(PAGE_REVISED_AT)) {
      const time = new Date(value).getTime();
      expect(Number.isNaN(time)).toBe(false);
      // 先の日付を入れると、検索エンジンは更新日を当てにしなくなる
      expect(time).toBeLessThanOrEqual(Date.now());
    }
  });
});

describe("keepLatest", () => {
  it("キーごとに、いちばん新しい日付を覚える", () => {
    const latest = new Map<string, number>();
    keepLatest(latest, "2026-12", "2026-12-05T00:00:00+09:00");
    keepLatest(latest, "2026-12", "2026-12-26T00:00:00+09:00");
    keepLatest(latest, "2026-12", "2026-12-12T00:00:00+09:00");
    keepLatest(latest, "2026-11", "2026-11-30T00:00:00+09:00");
    keepLatest(latest, "2026-11", "こわれた日付");

    expect(new Date(latest.get("2026-12")!).toISOString()).toBe("2026-12-25T15:00:00.000Z");
    expect(new Date(latest.get("2026-11")!).toISOString()).toBe("2026-11-29T15:00:00.000Z");
  });
});
