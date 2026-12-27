import { describe, expect, it } from "vitest";

import { cityleagueResultTitle, rankHeadingDeckName } from "@app/utils/cityleagueResultDetail";

const event = {
  title: "シティリーグ2027 シーズン2",
  shop_name: "GIRAFULLなんば店",
  prefecture_name: "大阪府",
};

describe("cityleagueResultTitle", () => {
  it("優勝デッキの呼び名が分かれば、大会名のすぐ後ろに置く", () => {
    expect(cityleagueResultTitle(event, "ドラパルトex(バシャーモ型)")).toBe(
      "シティリーグ2027 シーズン2 優勝はドラパルトex(バシャーモ型)｜GIRAFULLなんば店(大阪府) 結果・入賞デッキ",
    );
  });

  it("呼びようがないときは、大会名・店舗名だけの形にする", () => {
    const plain = "シティリーグ2027 シーズン2 GIRAFULLなんば店(大阪府) 結果・優勝デッキ";

    expect(cityleagueResultTitle(event, "")).toBe(plain);
    expect(cityleagueResultTitle(event, undefined)).toBe(plain);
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
