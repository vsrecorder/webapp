import { mkdtemp, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { parseExport, resolveExportPath, topStageOf } from "@app/dev/kizuna/loadKizunaExport";

// core-apiserver の export-kizuna が書き出す形（抜粋）
function rawExport(overrides: Record<string, unknown> = {}) {
  return {
    format_version: 1,
    exported_at: "2026-12-01T12:14:46.616255807+09:00",
    revision: "1a8d1c50901432108b2b9b750662ed46d54c6489",
    failed_users: 0,
    params: {
      stage_scores: { city_league: 0.85, gym_battle: 0.3, official_unknown: 0.3, freeform: 0.15 },
    },
    users: [
      {
        id: "u_aaaaaaaaaaaa",
        decks: [
          {
            id: "d_111111111111",
            created_at: "2026-07-09T10:00:00+09:00",
            archived: false,
            sprites: [
              { id: "0006", position: 1 },
              { id: "0025", position: 2 },
            ],
            aggregate: {
              event_day_count: 3,
              stage_counts: { gym_battle: 2, city_league: 1 },
              match_memo_count: 1,
              match_memo_length: 20,
              deck_code_count: 3,
              eve_code_count: 1,
              match_count: 12,
              wins: 5,
            },
            level: 98,
            // JSON のキーの順は API の順と違う（Go の map はキー順で書き出される）
            metrics: {
              care: { value: 0.3, points: 14, max_points: 47 },
              days: { value: 0.4, points: 15, max_points: 37 },
              devotion: { value: 0.05, points: 3, max_points: 47 },
              loyalty: { value: 0.69, points: 43, max_points: 62 },
              narrative: { value: 0.1, points: 3, max_points: 31 },
              trust: { value: 0.74, points: 20, max_points: 31 },
            },
          },
          {
            id: "d_222222222222",
            created_at: "0001-01-01T00:00:00Z",
            archived: true,
            aggregate: {
              event_day_count: 0,
              stage_counts: null,
              match_memo_count: 0,
              match_memo_length: 0,
              deck_code_count: 1,
              eve_code_count: 0,
              match_count: 0,
              wins: 0,
            },
            level: 0,
            metrics: {},
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe("parseExport", () => {
  it("gz を解いて画面用に詰め替える", () => {
    const buffer = gzipSync(Buffer.from(JSON.stringify(rawExport())));
    const result = parseExport(buffer, "/home/x/kizuna-20261201.json.gz");

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { data } = result;
    expect(data.userCount).toBe(1);
    expect(data.decks).toHaveLength(2);

    const [deck, empty] = data.decks;
    expect(deck.userId).toBe("u_aaaaaaaaaaaa");
    expect(deck.createdAt).toBe("2026-07-09");
    expect(deck.sprites).toEqual([
      { id: "0006", position: 1 },
      { id: "0025", position: 2 },
    ]);
    // 指標は API と同じ順に並べ直す
    expect(deck.metrics.map((m) => m.key)).toEqual(["loyalty", "devotion", "care", "days", "trust", "narrative"]);
    expect(deck.metrics[0].points).toBe(43);
    expect(deck.topStage).toBe("シティリーグ");
    expect(deck.matchCount).toBe(12);

    // 書き出し中に作られたデッキ（ゼロ値の日時）・スプライトや記録の無いデッキ
    expect(empty.createdAt).toBe("");
    expect(empty.sprites).toEqual([]);
    expect(empty.stageCounts).toEqual({});
    expect(empty.topStage).toBeNull();
    expect(empty.metrics.every((m) => m.points === 0)).toBe(true);
  });

  it("gz でないファイルも読める", () => {
    const result = parseExport(Buffer.from(JSON.stringify(rawExport())), "/tmp/kizuna.json");
    expect(result.ok).toBe(true);
  });

  it("スプライトの項目が無い古いファイルも読める", () => {
    const raw = rawExport();
    delete (raw.users[0].decks[0] as { sprites?: unknown }).sprites;
    const result = parseExport(Buffer.from(JSON.stringify(raw)), "/tmp/kizuna.json");
    expect(result.ok && result.data.decks[0].sprites).toEqual([]);
  });

  it("形式の版が違えば読まない", () => {
    const result = parseExport(Buffer.from(JSON.stringify(rawExport({ format_version: 2 }))), "/tmp/kizuna.json");
    expect(result.ok).toBe(false);
  });

  it("壊れたファイルは理由を返す", () => {
    const result = parseExport(Buffer.from("not json"), "/tmp/kizuna.json.gz");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toContain("/tmp/kizuna.json.gz");
  });
});

describe("topStageOf", () => {
  const scores = { city_league: 0.85, gym_battle: 0.3, official_unknown: 0.3, freeform: 0.15 };

  it("格のいちばん高い舞台", () => {
    expect(topStageOf({ gym_battle: 10, city_league: 1 }, scores)).toBe("city_league");
  });

  it("同じ格は名前順で先のもの", () => {
    expect(topStageOf({ official_unknown: 1, gym_battle: 1 }, scores)).toBe("gym_battle");
  });

  it("0件の分類は数えない・記録が無ければ null", () => {
    expect(topStageOf({ city_league: 0, freeform: 2 }, scores)).toBe("freeform");
    expect(topStageOf({}, scores)).toBeNull();
  });
});

describe("resolveExportPath", () => {
  it("環境変数があればそれを使う", async () => {
    expect(await resolveExportPath("/data/k.json.gz", "/nonexistent")).toBe("/data/k.json.gz");
  });

  it("無ければ kizuna-*.json(.gz) のうち更新日時の新しいもの", async () => {
    const dir = await mkdtemp(join(tmpdir(), "kizuna-"));
    for (const [name, time] of [
      ["kizuna-20261101.json.gz", 1_000],
      ["kizuna-20261201.json.gz", 3_000],
      ["kizuna-old.json", 2_000],
      // 名前が合わないものは見ない
      ["other-20261231.json.gz", 9_000],
    ] as const) {
      await writeFile(join(dir, name), "");
      await utimes(join(dir, name), time, time);
    }

    expect(await resolveExportPath(undefined, dir)).toBe(join(dir, "kizuna-20261201.json.gz"));
  });

  it("見つからなければ null", async () => {
    const dir = await mkdtemp(join(tmpdir(), "kizuna-"));
    expect(await resolveExportPath(undefined, dir)).toBeNull();
    expect(await resolveExportPath(undefined, join(dir, "missing"))).toBeNull();
  });
});
