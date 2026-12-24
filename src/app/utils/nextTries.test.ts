import { describe, expect, it } from "vitest";

import { nextTriesQuery, showsNextTries } from "@app/utils/nextTries";

describe("showsNextTries", () => {
  const today = "2026-12-24";

  it("使用デッキがあり、開催日が今日以降の記録だけ", () => {
    const at = (eventDate: string, deckId = "d1") => showsNextTries({ deckId, eventDate }, today);

    expect(at("2026-12-24T00:00:00Z")).toBe(true);
    expect(at("2026-12-27T00:00:00Z")).toBe(true);
    expect(at("2026-12-23T00:00:00Z")).toBe(false);
    expect(at("2026-12-24T00:00:00Z", "")).toBe(false);
    expect(at("")).toBe(false);
  });
});

describe("nextTriesQuery", () => {
  it("まだ作っていない記録では、除く記録を渡さない(空で送ると上流に断られ得る)", () => {
    expect(String(nextTriesQuery("d1", "r1"))).toBe("deck_id=d1&exclude_record_id=r1&limit=3");
    expect(String(nextTriesQuery("d1"))).toBe("deck_id=d1&limit=3");
  });
});
