import { describe, expect, it } from "vitest";

import { estimateKizuna } from "@app/utils/kizuna";
import type { DeckCodeType } from "@app/types/deck_code";
import type { DeckUsageItemType } from "@app/types/deck_usage_stat";
import type { RecordType } from "@app/types/record";

/*
 * きずなLv.の試算（estimateKizuna）の「出会ったばかり」の上限。
 *
 * 期待値は core-apiserver の internal/domain/entity/kizuna_test.go の
 * 「ジムバトルだけの初心者」の2ケースと同じ入力・同じ値にしている。
 * 両方の実装がずれていないことを、ここでも確かめる。
 */

const GYM_BATTLE_EVENT_ID = 100;
// official_event_id → type_id（4 = ジムバトル）
const officialEventTypes = new Map([[GYM_BATTLE_EVENT_ID, 4]]);

// ジムバトルの記録を1件ずつ作る。dates の日付が記録のある日になる
function gymRecords(dates: string[]): RecordType[] {
  return dates.map(
    (date, i) =>
      ({
        cursor: String(i),
        data: {
          id: `r${i}`,
          event_date: `${date}T00:00:00+09:00`,
          official_event_id: GYM_BATTLE_EVENT_ID,
          tonamel_event_id: "",
          unofficial_event_id: "",
        },
      }) as unknown as RecordType,
  );
}

// 登録時の1件だけ（大会の直前ではない日に作られた）
const deckCodes = [{ id: "c1", created_at: "2026-01-01T00:00:00+09:00" }] as unknown as DeckCodeType[];

function usageOf(count: number, wins: number): DeckUsageItemType {
  return {
    deck_id: "d1",
    count,
    wins,
    win_rate: count > 0 ? wins / count : 0,
  } as DeckUsageItemType;
}

function estimate(dates: string[], matches: number, wins: number) {
  const usage = usageOf(matches, wins);
  return estimateKizuna({
    records: gymRecords(dates),
    deckCodes,
    officialEventTypes,
    usage,
    allUsages: [usage],
    matchMemos: [],
  });
}

const pointsOf = (result: ReturnType<typeof estimateKizuna>) =>
  Object.fromEntries(result.metrics.map((m) => [m.key, m.points]));

describe("estimateKizuna の「出会ったばかり」の上限", () => {
  it("6戦・1日だけなら 49 に留まる（9戦に満たず、2日以上でもない）", () => {
    const result = estimate(Array(6).fill("2026-09-01"), 6, 3);
    expect(result.score).toBe(49);
    expect(pointsOf(result)).toEqual({ loyalty: 15, devotion: 22, care: 0, days: 6, trust: 6, narrative: 0 });
  });

  it("6戦でも6日に分けて連れて行っていれば抜け出す（2日以上かつ3戦以上）", () => {
    const dates = ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-05", "2026-09-06"];
    const result = estimate(dates, 6, 3);
    expect(result.score).toBe(67);
    expect(pointsOf(result)).toEqual({ loyalty: 16, devotion: 24, care: 0, days: 21, trust: 6, narrative: 0 });
  });

  it("2日あっても2戦なら日数の道は使えない", () => {
    const result = estimate(["2026-09-01", "2026-09-02"], 2, 1);
    expect(result.score).toBeLessThanOrEqual(49);
  });

  it("内訳の合計はきずなLv.に一致する", () => {
    for (const result of [estimate(Array(6).fill("2026-09-01"), 6, 3), estimate(["2026-09-01", "2026-09-02"], 3, 1)]) {
      expect(result.metrics.reduce((sum, m) => sum + m.points, 0)).toBe(result.score);
    }
  });
});
