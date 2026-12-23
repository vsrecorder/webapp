// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  recordHasDeckHint,
  recordMatchCountHint,
  rememberRecordDeck,
  rememberRecordMatchCount,
} from "@app/utils/recordSkeletonHint";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("recordSkeletonHint", () => {
  it("覚えていない記録は、使用デッキの登録ありとして扱う", () => {
    expect(recordHasDeckHint("unknown")).toBe(true);
    expect(recordHasDeckHint(undefined)).toBe(true);
  });

  it("未登録と分かった記録だけ false を返し、登録したら true に戻る", () => {
    rememberRecordDeck("record-1", "");
    expect(recordHasDeckHint("record-1")).toBe(false);
    expect(recordHasDeckHint("record-2")).toBe(true);

    rememberRecordDeck("record-1", "deck-1");
    expect(recordHasDeckHint("record-1")).toBe(true);
  });

  it("サーバでは利用者どうしで混ざるので覚えない", () => {
    vi.stubGlobal("window", undefined);
    rememberRecordDeck("record-3", "");
    rememberRecordMatchCount("record-3", 1);
    expect(recordHasDeckHint("record-3")).toBe(true);
    expect(recordMatchCountHint("record-3")).toBeUndefined();
  });

  it("対戦の件数は、最後に覚えた値を返す", () => {
    expect(recordMatchCountHint("record-4")).toBeUndefined();
    rememberRecordMatchCount("record-4", 1);
    expect(recordMatchCountHint("record-4")).toBe(1);
    rememberRecordMatchCount("record-4", 0);
    expect(recordMatchCountHint("record-4")).toBe(0);
  });
});
