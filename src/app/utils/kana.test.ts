import { describe, expect, it } from "vitest";

import { foldWidth, katakanaToHiragana } from "@app/utils/kana";

describe("katakanaToHiragana", () => {
  it("カタカナをひらがなにする(「ヴ」は「ゔ」)。ほかの文字はそのまま", () => {
    expect(katakanaToHiragana("サーナイトex")).toBe("さーないとex");
    expect(katakanaToHiragana("ヴ")).toBe("ゔ");
    expect(katakanaToHiragana("幕張")).toBe("幕張");
  });
});

describe("foldWidth", () => {
  it("全角の英数字・記号を半角にする", () => {
    expect(foldWidth("ＣＬ２０２７")).toBe("CL2027");
    expect(foldWidth("ｅｘ（仮）１００％")).toBe("ex(仮)100%");
    expect(foldWidth("！～")).toBe("!~");
  });

  it("半角カタカナを全角にする。濁点・半濁点は前の文字と合成する", () => {
    expect(foldWidth("ｶﾞﾌﾞﾘｱｽ")).toBe("ガブリアス");
    expect(foldWidth("ﾊﾟｰﾓｯﾄ")).toBe("パーモット");
    expect(foldWidth("ｼﾃｨ･ﾘｰｸﾞ")).toBe("シティ・リーグ");
  });

  it("ほかの文字には触れない(幅のほかの違いは寄せない)", () => {
    expect(foldWidth("大会用 サーナイト ex")).toBe("大会用 サーナイト ex");
    expect(foldWidth("①㈱🥇")).toBe("①㈱🥇");
    // 全角の空白はそのまま(語の区切りは呼び出し側が扱う)
    expect(foldWidth("優勝　ＣＬ")).toBe("優勝　CL");
    expect(foldWidth("")).toBe("");
  });
});
