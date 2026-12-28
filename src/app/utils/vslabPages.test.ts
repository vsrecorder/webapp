import { describe, expect, it } from "vitest";

import {
  isVslabEnvironment,
  vslabEnvironmentPageUrl,
  vslabEventDatePageUrl,
  vslabEventPageUrl,
} from "@app/utils/vslabPages";

describe("バトラボの対応するページの URL", () => {
  it("大会は公式イベントの ID で引く", () => {
    expect(vslabEventPageUrl(1001234)).toBe("https://lab.vsrecorder.mobi/events/1001234");
  });

  it("開催日は YYYY-MM-DD で引く", () => {
    expect(vslabEventDatePageUrl("2026-12-26")).toBe(
      "https://lab.vsrecorder.mobi/events/date/2026-12-26",
    );
  });

  it("環境は、トップに ?env= を付けた形(バトラボの正規の URL)", () => {
    expect(vslabEnvironmentPageUrl("m7")).toBe("https://lab.vsrecorder.mobi/?env=m7");
  });
});

describe("isVslabEnvironment", () => {
  it("『30th CELEBRATION』(2026-09-16〜)以降の環境はバトラボにある", () => {
    expect(isVslabEnvironment({ from_date: "2026-09-16T00:00:00+09:00" })).toBe(true);
    expect(isVslabEnvironment({ from_date: "2026-12-05T00:00:00+09:00" })).toBe(true);
  });

  it("それより前の環境は無い", () => {
    expect(isVslabEnvironment({ from_date: "2026-07-18T00:00:00+09:00" })).toBe(false);
  });

  it("開始日は JST の暦日で比べる(UTC では前日の 15 時)", () => {
    expect(isVslabEnvironment({ from_date: new Date("2026-09-15T15:00:00Z") })).toBe(true);
  });
});
