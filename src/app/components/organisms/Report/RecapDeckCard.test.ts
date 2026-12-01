import { describe, expect, it } from "vitest";

import { recapRecordFontSize } from "@app/components/organisms/Report/RecapDeckCard";

// 数字 0.6em・漢字2字で 1em と見積もった戦績の幅
const estimatedWidth = (wins: number, losses: number) =>
  recapRecordFontSize(wins, losses) * ((String(wins) + String(losses)).length * 0.6 + 1);

describe("recapRecordFontSize", () => {
  it("桁の少ない戦績は既定の 88px のまま", () => {
    expect(recapRecordFontSize(3, 2)).toBe(88);
    expect(recapRecordFontSize(13, 8)).toBe(88);
  });

  it("4桁(34勝23敗)は 88px より小さくして折り返さない", () => {
    expect(recapRecordFontSize(34, 23)).toBeLessThan(88);
  });

  it("桁が増えるほど小さくなり、どの桁数でも列幅(約261px)に収まる", () => {
    const cases: [number, number][] = [
      [9, 8],
      [34, 23],
      [108, 92],
      [108, 192],
      [1008, 992],
    ];
    const sizes = cases.map(([w, l]) => recapRecordFontSize(w, l));
    for (let i = 1; i < sizes.length; i++) {
      expect(sizes[i]).toBeLessThanOrEqual(sizes[i - 1]);
    }
    for (const [w, l] of cases) {
      expect(estimatedWidth(w, l)).toBeLessThanOrEqual(261);
    }
  });
});
