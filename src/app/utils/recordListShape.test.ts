// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import {
  RECORD_LIST_SHAPE_COOKIE,
  RECORD_LIST_SHAPE_LIMIT,
  RecordCardShape,
  UNKNOWN_RECORD_LIST_SHAPE,
  formatRecordListShape,
  parseRecordListShape,
} from "@app/utils/recordListPrefs";
import {
  forgetRecordLists,
  readRecordListShapeValue,
  rememberRecordList,
} from "@app/utils/recordListShape";

const card = (type: RecordCardShape["type"], startsMonth = false): RecordCardShape => ({
  type,
  startsMonth,
});

beforeEach(() => {
  document.cookie = `${RECORD_LIST_SHAPE_COOKIE}=; path=/; max-age=0`;
});

describe("記録一覧の形の読み書き", () => {
  it("書いた形をそのまま読み戻せる", () => {
    const shape = {
      all: [card("official", true), card("tonamel"), card("unofficial", true)],
      official: [card("official", true)],
      tonamel: null,
      unofficial: [],
    };
    expect(formatRecordListShape(shape)).toBe("OtU.O.-.e");
    expect(parseRecordListShape("OtU.O.-.e")).toEqual(shape);
  });

  it("上限を超えた枚数は切り捨てる", () => {
    const cards = Array.from({ length: 30 }, (_, i) => card("official", i === 0));
    const value = formatRecordListShape({ ...UNKNOWN_RECORD_LIST_SHAPE, all: cards });
    expect(parseRecordListShape(value).all).toHaveLength(RECORD_LIST_SHAPE_LIMIT);
  });

  it("無い・壊れた・書き換えられた値は「分からない」にする", () => {
    // 先頭のカードの前には必ず月の見出しが入るので、小文字で始まる値も捨てる
    for (const value of [undefined, null, "", "O", "O.-.-", "o.-.-.-", "X.-.-.-", "O".repeat(99) + ".-.-.-"]) {
      expect(parseRecordListShape(value)).toEqual(UNKNOWN_RECORD_LIST_SHAPE);
    }
  });
});

describe("記録一覧の形を覚える", () => {
  it("タブごとに覚え、ほかのタブの分は残す", () => {
    rememberRecordList("all", [card("official", true), card("tonamel", true)]);
    rememberRecordList("tonamel", [card("tonamel", true)]);
    rememberRecordList("unofficial", []);
    expect(readRecordListShapeValue()).toBe("OT.-.T.e");
  });

  it("「すべて」が0件なら、ほかのタブも0件と覚える", () => {
    rememberRecordList("official", [card("official", true)]);
    rememberRecordList("all", []);
    expect(readRecordListShapeValue()).toBe("e.e.e.e");
  });

  it("記録を増減したら、全部のタブを忘れる", () => {
    rememberRecordList("all", []);
    forgetRecordLists();
    expect(readRecordListShapeValue()).toBe("-.-.-.-");
  });
});
