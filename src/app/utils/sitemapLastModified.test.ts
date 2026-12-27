import { describe, expect, it } from "vitest";

import {
  PAGE_REVISED_AT,
  keepLatest,
  sitemapLastModified,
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
