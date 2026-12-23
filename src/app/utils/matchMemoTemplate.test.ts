import { describe, expect, it } from "vitest";

import {
  addCauseWord,
  ensureTemplateLine,
  hasCauseWord,
  removeCauseWord,
  templateLineEnd,
} from "./matchMemoTemplate";

describe("addCauseWord", () => {
  it("空のメモには語だけを入れる", () => {
    expect(addCauseWord("", "事故")).toBe("事故");
    expect(addCauseWord("  ", "事故")).toBe("事故");
  });

  it("書いてある文の末尾に「／」で足す", () => {
    expect(addCauseWord("サポートが引けなかった", "事故")).toBe("サポートが引けなかった／事故");
    expect(addCauseWord("事故", "プレミ")).toBe("事故／プレミ");
  });

  it("末尾の空白は詰めてから足す", () => {
    expect(addCauseWord("事故  ", "種切れ")).toBe("事故／種切れ");
  });

  it("行の型の行があれば、最初のその行の直前の行に足す", () => {
    expect(addCauseWord("事故\n次に試すこと：ボス温存", "種切れ")).toBe("事故／種切れ\n次に試すこと：ボス温存");
    expect(addCauseWord("事故\n相手の動き：ネオラント\n次に試すこと：ボス温存", "プレミ")).toBe(
      "事故／プレミ\n相手の動き：ネオラント\n次に試すこと：ボス温存",
    );
  });

  it("行の型の行が先頭なら、上に新しい行で入れる", () => {
    expect(addCauseWord("次に試すこと：ボス温存", "事故")).toBe("事故\n次に試すこと：ボス温存");
    expect(addCauseWord("相手の動き：ネオラント", "事故")).toBe("事故\n相手の動き：ネオラント");
  });

  it("行の型の行の直前の行が空なら、その行に入れる", () => {
    expect(addCauseWord("メモ\n\n次に試すこと：ボス温存", "事故")).toBe("メモ\n事故\n次に試すこと：ボス温存");
  });

  it("行の型の行がなければ最後の行に足す", () => {
    expect(addCauseWord("1行目\n2行目", "事故")).toBe("1行目\n2行目／事故");
  });
});

describe("hasCauseWord", () => {
  it("区切られた語として入っているときだけ true", () => {
    expect(hasCauseWord("事故／プレミ", "事故")).toBe(true);
    expect(hasCauseWord("サポートが引けず／事故", "事故")).toBe(true);
    expect(hasCauseWord("事故った", "事故")).toBe(false);
  });

  it("行の型の行の中の語は数えない", () => {
    expect(hasCauseWord("次に試すこと：事故を減らす", "事故")).toBe(false);
    expect(hasCauseWord("相手の動き：時間切れ狙い", "時間切れ")).toBe(false);
  });
});

describe("removeCauseWord", () => {
  it("区切られた語だけを外す", () => {
    expect(removeCauseWord("事故／プレミ", "事故")).toBe("プレミ");
    expect(removeCauseWord("サポートが引けず／事故／種切れ", "事故")).toBe("サポートが引けず／種切れ");
  });

  it("語だけの行は行ごと詰める", () => {
    expect(removeCauseWord("事故\n次に試すこと：ボス温存", "事故")).toBe("次に試すこと：ボス温存");
  });

  it("文中の語と行の型の行には触らない", () => {
    expect(removeCauseWord("事故った", "事故")).toBe("事故った");
    expect(removeCauseWord("次に試すこと：事故を減らす", "事故")).toBe("次に試すこと：事故を減らす");
  });

  it("足してから外すと元に戻る", () => {
    const memo = "サポートが引けなかった\n相手の動き：ネオラント\n次に試すこと：ボス温存";
    expect(removeCauseWord(addCauseWord(memo, "事故"), "事故")).toBe(memo);
  });
});

describe("ensureTemplateLine", () => {
  it("空なら行の頭だけを入れ、末尾にカーソルを置く", () => {
    expect(ensureTemplateLine("", "次に試すこと：")).toEqual({ memo: "次に試すこと：", cursor: 7 });
    expect(ensureTemplateLine("", "相手の動き：")).toEqual({ memo: "相手の動き：", cursor: 6 });
  });

  it("書いてあれば新しい行に入れる", () => {
    expect(ensureTemplateLine("事故", "次に試すこと：")).toEqual({ memo: "事故\n次に試すこと：", cursor: 10 });
    expect(ensureTemplateLine("事故\n", "次に試すこと：")).toEqual({ memo: "事故\n次に試すこと：", cursor: 10 });
  });

  it("すでにあれば中身は変えず、その行の末尾を返す", () => {
    const memo = "事故\n次に試すこと：ボス温存\n補足";
    expect(ensureTemplateLine(memo, "次に試すこと：")).toEqual({ memo, cursor: "事故\n次に試すこと：ボス温存".length });
  });

  it("「相手の動き：」は「次に試すこと：」の行の上に入れる", () => {
    expect(ensureTemplateLine("事故\n次に試すこと：ボス温存", "相手の動き：")).toEqual({
      memo: "事故\n相手の動き：\n次に試すこと：ボス温存",
      cursor: "事故\n相手の動き：".length,
    });
    expect(ensureTemplateLine("次に試すこと：ボス温存", "相手の動き：")).toEqual({ memo: "相手の動き：\n次に試すこと：ボス温存", cursor: 6 });
  });

  it("「次に試すこと：」は「相手の動き：」の行より下に入れる", () => {
    expect(ensureTemplateLine("相手の動き：ネオラント", "次に試すこと：")).toEqual({
      memo: "相手の動き：ネオラント\n次に試すこと：",
      cursor: "相手の動き：ネオラント\n次に試すこと：".length,
    });
  });

  it("「自分の動き：」は「相手の動き：」「次に試すこと：」の行の上に入れる", () => {
    expect(ensureTemplateLine("事故\n相手の動き：ネオラント\n次に試すこと：ボス温存", "自分の動き：")).toEqual({
      memo: "事故\n自分の動き：\n相手の動き：ネオラント\n次に試すこと：ボス温存",
      cursor: "事故\n自分の動き：".length,
    });
    expect(ensureTemplateLine("次に試すこと：ボス温存", "自分の動き：")).toEqual({
      memo: "自分の動き：\n次に試すこと：ボス温存",
      cursor: 6,
    });
  });

  it("「相手の動き：」は「自分の動き：」の行より下に入れる", () => {
    expect(ensureTemplateLine("自分の動き：後攻で手札が重い\n次に試すこと：ボス温存", "相手の動き：")).toEqual({
      memo: "自分の動き：後攻で手札が重い\n相手の動き：\n次に試すこと：ボス温存",
      cursor: "自分の動き：後攻で手札が重い\n相手の動き：".length,
    });
  });

  it("原因の語は「自分の動き：」の行より上に足す", () => {
    expect(addCauseWord("自分の動き：後攻で手札が重い", "事故")).toBe("事故\n自分の動き：後攻で手札が重い");
    expect(hasCauseWord("自分の動き：プレミした", "プレミ")).toBe(false);
  });

  it("半角のコロンでも同じ行の型とみなす", () => {
    expect(templateLineEnd("次に試すこと:ボス温存", "次に試すこと：")).toBe(11);
    expect(templateLineEnd("相手の動き:ネオラント", "相手の動き：")).toBe(11);
  });
});
