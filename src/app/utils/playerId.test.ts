import { describe, expect, it } from "vitest";

import { isPlayerLinkLocked, isValidPlayerId, normalizePlayerId, playerIdInputError } from "./playerId";

describe("normalizePlayerId", () => {
  it("全角数字を半角にする", () => {
    expect(normalizePlayerId("１２３４５６７８９０")).toBe("1234567890");
  });

  it("空白・ハイフンの区切りを取り除く", () => {
    expect(normalizePlayerId(" 1234 5678 90 ")).toBe("1234567890");
    expect(normalizePlayerId("1234-5678-90")).toBe("1234567890");
    expect(normalizePlayerId("１２３４－５６７８ー９０")).toBe("1234567890");
    expect(normalizePlayerId("1234567890\n")).toBe("1234567890");
  });

  it("数字以外の文字は残す(あとの確認で弾く)", () => {
    expect(normalizePlayerId("AbCdEfGh12345678")).toBe("AbCdEfGh12345678");
  });
});

describe("isValidPlayerId", () => {
  it("半角数字10桁だけを通す", () => {
    expect(isValidPlayerId("1234567890")).toBe(true);
    expect(isValidPlayerId("0000000001")).toBe(true);
  });

  it("桁数の違うもの・数字以外を含むものは通さない", () => {
    for (const id of ["", "123456789", "12345678901", "12345abcde", "１２３４５６７８９０", "AbCdEfGh12345678", " 1234567890"]) {
      expect(isValidPlayerId(id), id).toBe(false);
    }
  });
});

describe("playerIdInputError", () => {
  it("打っている途中(桁が足りないだけ)は何も言わない", () => {
    expect(playerIdInputError("")).toBeNull();
    expect(playerIdInputError("123")).toBeNull();
    expect(playerIdInputError("1234567890")).toBeNull();
    expect(playerIdInputError("１２３４ ５６７８ ９０")).toBeNull();
  });

  it("数字以外が混ざったら、ユーザIDとの取り違えに触れて知らせる", () => {
    expect(playerIdInputError("AbCdEfGh12345678")).toContain("バトレコのユーザIDとは別のもの");
    expect(playerIdInputError("12345a")).toContain("半角数字10桁");
  });

  it("桁が多すぎたら、いまの桁数を添えて知らせる", () => {
    expect(playerIdInputError("12345678901")).toBe("プレイヤーIDは10桁です(いま11桁)");
  });
});

describe("isPlayerLinkLocked", () => {
  const now = new Date("2026-12-27T12:00:00+09:00");

  it("形の合うIDは、変更できる日が来るまで変えられない", () => {
    expect(isPlayerLinkLocked({ player_id: "1234567890", locked_until: "2027-01-05T10:00:00+09:00" }, now)).toBe(true);
    expect(isPlayerLinkLocked({ player_id: "1234567890", locked_until: "2026-12-01T10:00:00+09:00" }, now)).toBe(false);
  });

  it("形の合わないIDは、期間の途中でも入れ直せる", () => {
    for (const id of ["123456789", "12345678901", "AbCdEfGh12345678"]) {
      expect(isPlayerLinkLocked({ player_id: id, locked_until: "2027-01-05T10:00:00+09:00" }, now), id).toBe(false);
    }
  });

  it("未連携は変えられる", () => {
    expect(isPlayerLinkLocked(null, now)).toBe(false);
    expect(isPlayerLinkLocked(undefined, now)).toBe(false);
  });
});
