import { describe, expect, it } from "vitest";

import {
  SpriteNames,
  matchesNameOrSprites,
  matchesSearch,
  normalizeForSearch,
  spriteNamesOf,
} from "@app/utils/searchText";

/*
 * 選択肢・候補の検索。名前は人によって略す(「ドラパ」「リザ」)ので、アイコンのポケモン名も探す対象に入れる。
 */

const names: SpriteNames = new Map([
  ["887", "ドラパルト"],
  ["6", "リザードン"],
  ["10034", "メガリザードンＸ"],
]);

describe("normalizeForSearch", () => {
  it("全角・半角、大文字・小文字、カタカナ・ひらがな、空白の違いを無視する", () => {
    expect(normalizeForSearch("ﾄﾞﾗﾊﾟﾙﾄ EX")).toBe(normalizeForSearch("どらぱるとex"));
    expect(normalizeForSearch("メガリザードンＸ")).toBe("めがりざーどんx");
  });
});

describe("matchesSearch", () => {
  it("検索語が、どれかの文字列に含まれれば当たる", () => {
    expect(matchesSearch("りざ", ["ドラパ", "リザードン"])).toBe(true);
    expect(matchesSearch("さーな", ["ドラパ", "リザードン"])).toBe(false);
  });

  it("空の検索語は何にでも当たる。空の文字列・無い値は読み飛ばす", () => {
    expect(matchesSearch("  ", [])).toBe(true);
    expect(matchesSearch("どら", ["", null, undefined])).toBe(false);
  });
});

describe("spriteNamesOf", () => {
  it("スプライトの ID からポケモン名を引く。ゼロ埋めの有無は区別しない", () => {
    expect(spriteNamesOf([{ id: "0887" }, { id: "6" }], names)).toEqual(["ドラパルト", "リザードン"]);
  });

  it("空いた枠・名前の分からない ID は飛ばす", () => {
    expect(spriteNamesOf([null, { id: "9999" }, undefined, { id: "0006" }], names)).toEqual(["リザードン"]);
    expect(spriteNamesOf(undefined, names)).toEqual([]);
  });
});

describe("matchesNameOrSprites", () => {
  // 「ドラパ」と名付けたデッキ(アイコンはドラパルトとリザードン)
  const sprites = [{ id: "0887" }, { id: "0006" }];

  it("名前に含まれれば当たる", () => {
    expect(matchesNameOrSprites("どらぱ", "ドラパ", sprites, names)).toBe(true);
  });

  it("名前には無くても、アイコンのポケモン名に含まれれば当たる", () => {
    expect(matchesNameOrSprites("ドラパルト", "ドラパ", sprites, names)).toBe(true);
    expect(matchesNameOrSprites("りざーどん", "ドラパ", sprites, names)).toBe(true);
    // 全角の英字で登録された名前も、半角で引ける
    expect(matchesNameOrSprites("リザードンx", "メガリザ", [{ id: "10034" }], names)).toBe(true);
  });

  it("名前にもアイコンにも無ければ当たらない", () => {
    expect(matchesNameOrSprites("サーナイト", "ドラパ", sprites, names)).toBe(false);
  });

  it("ポケモン名がまだ届いていないあいだは、名前だけで探す", () => {
    const empty: SpriteNames = new Map();
    expect(matchesNameOrSprites("どらぱ", "ドラパ", sprites, empty)).toBe(true);
    expect(matchesNameOrSprites("ドラパルト", "ドラパ", sprites, empty)).toBe(false);
  });
});
