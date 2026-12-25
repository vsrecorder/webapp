import { describe, expect, it } from "vitest";

import { deckOptionDateLabel } from "@app/utils/deckOptions";

/*
 * 使用デッキの選択肢の1行に出す日付。
 *
 * 選択肢は「最後に使った日」と「登録した日」の新しいほうの順に並ぶ。行にも同じ日を出す
 * (登録日だけを出すと、最近使った順に並んだ行の日付が順不同に見える)。
 */
describe("deckOptionDateLabel", () => {
  // 登録は日本時間の 2026-12-10 08:00(UTC では 12-09 23:00)
  const created_at = new Date("2026-12-09T23:00:00Z");

  it("登録したあとに使ったデッキは、最後に使った日を出す", () => {
    expect(deckOptionDateLabel({ created_at, last_used_on: "2026-12-20" })).toBe("最終使用：2026年12月20日(日)");
  });

  it("登録した日に使ったデッキも、最後に使った日を出す(登録日は日本時間の暦日で比べる)", () => {
    expect(deckOptionDateLabel({ created_at, last_used_on: "2026-12-10" })).toBe("最終使用：2026年12月10日(木)");
  });

  it("まだ使っていないデッキは、登録日を出す", () => {
    expect(deckOptionDateLabel({ created_at, last_used_on: "" })).toBe("登録日：2026年12月10日(木)");
  });

  // 以前の日付で記録を付けたデッキ。並びは登録した日で決まるので、行にも登録日を出す
  it("登録した日のほうが新しいデッキは、登録日を出す", () => {
    expect(deckOptionDateLabel({ created_at, last_used_on: "2026-12-09" })).toBe("登録日：2026年12月10日(木)");
  });

  it("最後に使った日を返さない取り方・読めない値では、これまでどおり登録日を出す", () => {
    expect(deckOptionDateLabel({ created_at })).toBe("登録日：2026年12月10日(木)");
    expect(deckOptionDateLabel({ created_at, last_used_on: "いつか" })).toBe("登録日：2026年12月10日(木)");
  });
});
