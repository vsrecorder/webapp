// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  recordHasDeckHint,
  recordMatchCountHint,
  rememberRecordIfUnknown,
  rememberRecordDeck,
  rememberRecordMatchCount,
} from "@app/utils/recordSkeletonHint";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("recordSkeletonHint", () => {
  it("覚えていない記録は undefined を返す", () => {
    expect(recordHasDeckHint("unknown")).toBeUndefined();
    expect(recordHasDeckHint(undefined)).toBeUndefined();
  });

  it("未登録と分かった記録だけ false を返し、登録したら true に戻る", () => {
    rememberRecordDeck("record-1", "");
    expect(recordHasDeckHint("record-1")).toBe(false);
    expect(recordHasDeckHint("record-2")).toBeUndefined();

    rememberRecordDeck("record-1", "deck-1");
    expect(recordHasDeckHint("record-1")).toBe(true);
  });

  it("サーバでは利用者どうしで混ざるので覚えない", () => {
    vi.stubGlobal("window", undefined);
    rememberRecordDeck("record-3", "");
    rememberRecordMatchCount("record-3", 1);
    expect(recordHasDeckHint("record-3")).toBeUndefined();
    expect(recordMatchCountHint("record-3")).toBeUndefined();
  });

  it("対戦の件数は、最後に覚えた値を返す", () => {
    expect(recordMatchCountHint("record-4")).toBeUndefined();
    rememberRecordMatchCount("record-4", 1);
    expect(recordMatchCountHint("record-4")).toBe(1);
    rememberRecordMatchCount("record-4", 0);
    expect(recordMatchCountHint("record-4")).toBe(0);
  });

  it("rememberRecordIfUnknown は、覚えていないことだけを覚える", () => {
    rememberRecordIfUnknown("record-5", { hasDeck: false, matchCount: 2 });
    expect(recordHasDeckHint("record-5")).toBe(false);
    expect(recordMatchCountHint("record-5")).toBe(2);

    rememberRecordIfUnknown("record-5", { hasDeck: true, matchCount: 5 });
    expect(recordHasDeckHint("record-5")).toBe(false);
    expect(recordMatchCountHint("record-5")).toBe(2);

    // 分からないこと(undefined)は覚えない。0件は「分かっている」
    rememberRecordIfUnknown("record-6", { hasDeck: undefined, matchCount: undefined });
    rememberRecordIfUnknown("record-6", { hasDeck: false, matchCount: 0 });
    expect(recordHasDeckHint("record-6")).toBe(false);
    expect(recordMatchCountHint("record-6")).toBe(0);
  });
});
