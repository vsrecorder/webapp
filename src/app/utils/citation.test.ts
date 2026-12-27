import { describe, expect, it } from "vitest";

import { citationText, citationUrl } from "@app/utils/citation";

describe("citationUrl", () => {
  it("公開ドメインの、そのページの URL にする(utm などは付けない)", () => {
    expect(citationUrl("/cityleague_results/dates/2026-11-14", "vsrecorder.mobi")).toBe(
      "https://vsrecorder.mobi/cityleague_results/dates/2026-11-14",
    );
  });
});

describe("citationText", () => {
  it("サイト名・ページの題名・URL を 1 行にする", () => {
    expect(
      citationText({
        title: "2026年11月14日のシティリーグ入賞デッキ一覧",
        url: "https://vsrecorder.mobi/cityleague_results/dates/2026-11-14",
      }),
    ).toBe(
      "出典: バトレコ「2026年11月14日のシティリーグ入賞デッキ一覧」 https://vsrecorder.mobi/cityleague_results/dates/2026-11-14",
    );
  });

  it("改行を含まない(貼った先で 1 行のまま)", () => {
    expect(citationText({ title: "題名", url: "https://example.com/a" })).not.toMatch(/\n/);
  });
});
