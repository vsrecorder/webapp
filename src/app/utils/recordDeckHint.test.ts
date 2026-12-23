// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { recordHasDeckHint, rememberRecordDeck } from "@app/utils/recordDeckHint";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("recordDeckHint", () => {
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
    expect(recordHasDeckHint("record-3")).toBe(true);
  });
});
