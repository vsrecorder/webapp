import { describe, expect, it } from "vitest";

import { cityleagueResultTitle, rankHeadingDeckName } from "@app/utils/cityleagueResultDetail";

const event = {
  title: "シティリーグ2027 シーズン2",
  shop_name: "GIRAFULLなんば店",
  prefecture_name: "大阪府",
  date: new Date("2026-12-06T00:00:00+09:00"),
};

describe("cityleagueResultTitle", () => {
  it("優勝デッキの呼び名が分かれば、大会名のすぐ後ろに置く", () => {
    expect(cityleagueResultTitle(event, "ドラパルトex(バシャーモ型)")).toBe(
      "シティリーグ2027 シーズン2 優勝はドラパルトex(バシャーモ型)｜12/6 GIRAFULLなんば店(大阪府) 結果・入賞デッキ",
    );
  });

  it("呼びようがないときは、大会名・開催日・店舗名の形にする", () => {
    const plain = "シティリーグ2027 シーズン2 12/6 GIRAFULLなんば店(大阪府) 結果・優勝デッキ";

    expect(cityleagueResultTitle(event, "")).toBe(plain);
    expect(cityleagueResultTitle(event, undefined)).toBe(plain);
  });

  it("開催日は日本時間の月日で、同じ店舗の別の回と題名が重ならない", () => {
    // API は開催日を UTC の時刻で返す(日本時間の 0 時 = 前日の 15 時)
    const first = { ...event, date: "2026-12-31T15:00:00Z" };
    const second = { ...event, date: "2027-01-10T15:00:00Z" };

    expect(cityleagueResultTitle(first, "ドラパルトex")).toContain("｜1/1 GIRAFULLなんば店");
    expect(cityleagueResultTitle(second, "ドラパルトex")).toContain("｜1/11 GIRAFULLなんば店");
    expect(cityleagueResultTitle(first, "ドラパルトex")).not.toBe(
      cityleagueResultTitle(second, "ドラパルトex"),
    );
  });

  it("開催日が読めないときは、日付を入れない", () => {
    expect(cityleagueResultTitle({ ...event, date: "" }, undefined)).toBe(
      "シティリーグ2027 シーズン2 GIRAFULLなんば店(大阪府) 結果・優勝デッキ",
    );
  });
});

describe("rankHeadingDeckName", () => {
  const deckNameOf = (deckCode: string) => ({ A: "ドラパルトex", B: "サーナイトex" })[deckCode] ?? "";

  it("優勝の節では、優勝デッキの呼び名を返す", () => {
    expect(rankHeadingDeckName({ key: "1", results: [{ deck_code: "A" }] }, deckNameOf)).toBe(
      "ドラパルトex",
    );
  });

  it("優勝が複数いれば区切って並べ、呼びようのないデッキは省く", () => {
    const section = { key: "1", results: [{ deck_code: "A" }, { deck_code: "" }, { deck_code: "B" }] };

    expect(rankHeadingDeckName(section, deckNameOf)).toBe("ドラパルトex / サーナイトex");
    expect(rankHeadingDeckName({ key: "1", results: [{ deck_code: "" }] }, deckNameOf)).toBe("");
  });

  it("準優勝より下の節には出さない", () => {
    expect(rankHeadingDeckName({ key: "2", results: [{ deck_code: "A" }] }, deckNameOf)).toBe("");
    expect(rankHeadingDeckName({ key: "9", results: [{ deck_code: "B" }] }, deckNameOf)).toBe("");
  });
});
