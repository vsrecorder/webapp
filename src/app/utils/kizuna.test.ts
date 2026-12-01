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

/*
 * dates の日付に記録を1件ずつ作り、matchesPerRecord の数だけ対戦を付けて試算する。
 * usageCount は戦績API（usage.count）の対戦数。集計対象外の記録の対戦は含まない値なので、
 * 省略時は対戦の合計と同じにする。
 */
function estimate(dates: string[], matchesPerRecord: number[], wins: number, usageCount?: number) {
  const total = matchesPerRecord.reduce((sum, n) => sum + n, 0);
  const usage = usageOf(usageCount ?? total, wins);
  const records = gymRecords(dates);
  return estimateKizuna({
    records,
    deckCodes,
    officialEventTypes,
    usage,
    allUsages: [usage],
    matchMemos: [],
    matchCountsByRecord: new Map(records.map((r, i) => [r.data.id, matchesPerRecord[i] ?? 0])),
  });
}

// 1日に対戦をまとめた記録（その日の対戦が matches 戦）
const oneDay = (matches: number) => estimate(["2026-09-01"], [matches], Math.floor(matches / 2));

const pointsOf = (result: ReturnType<typeof estimateKizuna>) =>
  Object.fromEntries(result.metrics.map((m) => [m.key, m.points]));

describe("estimateKizuna の「出会ったばかり」の上限", () => {
  it("6戦・1日だけなら 49 に留まる（9戦に満たず、2日以上でもない）", () => {
    const result = estimate(Array(6).fill("2026-09-01"), [1, 1, 1, 1, 1, 1], 3);
    expect(result.score).toBe(49);
    expect(pointsOf(result)).toEqual({ loyalty: 15, devotion: 22, care: 0, days: 6, trust: 6, narrative: 0 });
  });

  it("6戦でも6日に分けて連れて行っていれば抜け出す（2日以上かつ3戦以上）", () => {
    const dates = ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-05", "2026-09-06"];
    const result = estimate(dates, [1, 1, 1, 1, 1, 1], 3);
    expect(result.score).toBe(67);
    expect(pointsOf(result)).toEqual({ loyalty: 16, devotion: 24, care: 0, days: 21, trust: 6, narrative: 0 });
  });

  // 以下は「上限が無ければ 49 を超える」入力で、上限が効いているか（49 ちょうどか）を確かめる。
  // デッキコードの組み直しや大きな舞台で点を積んだデッキ
  const strong = (dates: string[], matchesPerRecord: number[], usageCount?: number) => {
    const total = matchesPerRecord.reduce((sum, n) => sum + n, 0);
    const usage = usageOf(usageCount ?? total, Math.floor(total / 2));
    const records = gymRecords(dates);
    return estimateKizuna({
      records,
      deckCodes: Array.from({ length: 13 }, (_, i) => ({
        id: `c${i}`,
        created_at: `${dates[0]}T00:00:00+09:00`,
      })) as unknown as DeckCodeType[],
      officialEventTypes,
      usage,
      allUsages: [usage],
      matchMemos: [],
      matchCountsByRecord: new Map(records.map((r, i) => [r.data.id, matchesPerRecord[i] ?? 0])),
    }).score;
  };

  it("1日だけなら8戦まで留まり、9戦で抜け出す（対戦数の道）", () => {
    expect(strong(["2026-09-01"], [8])).toBe(49);
    expect(strong(["2026-09-01"], [9])).toBeGreaterThan(49);
  });

  it("2日あっても2戦なら留まり、3戦で抜け出す（日数の道）", () => {
    expect(strong(["2026-09-01", "2026-09-02"], [1, 1])).toBe(49);
    expect(strong(["2026-09-01", "2026-09-02"], [2, 1])).toBeGreaterThan(49);
  });

  it("記録が2日あっても、対戦のある日が1日なら日数の道は使えない", () => {
    expect(strong(["2026-09-01", "2026-09-02"], [3, 0])).toBe(49);
  });

  it("集計対象外の記録の対戦も、判定の対戦数に含める（API と同じ）", () => {
    // usage.count は集計対象外の1戦を数えず2戦。判定は記録ごとの対戦数（3戦）で行う
    expect(strong(["2026-09-01", "2026-09-02"], [2, 1], 2)).toBeGreaterThan(49);
  });

  it("内訳の合計はきずなLv.に一致する", () => {
    for (const result of [
      estimate(Array(6).fill("2026-09-01"), [1, 1, 1, 1, 1, 1], 3),
      estimate(["2026-09-01", "2026-09-02"], [2, 1], 1),
      oneDay(9),
    ]) {
      expect(result.metrics.reduce((sum, m) => sum + m.points, 0)).toBe(result.score);
    }
  });
});
