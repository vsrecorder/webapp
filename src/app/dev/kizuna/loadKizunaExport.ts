import { readdir, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

import type { DevKizunaDeck, DevKizunaExport, DevKizunaMetric } from "@app/dev/kizuna/types";

/*
 * 作業機専用のきずな一覧（/dev/kizuna）のデータを読む。サーバ側でだけ使う（node:fs を使う）。
 *
 * 読むのは core-apiserver の cmd/export-kizuna が本番から書き出したファイル。
 * 場所は環境変数 KIZUNA_EXPORT_PATH で指定する。無ければホームディレクトリの
 * kizuna-*.json(.gz) のうち、いちばん新しいものを読む。
 */

// 対応している書き出しファイルの形式の版（core-apiserver の kizunatool.FormatVersion）
export const SUPPORTED_FORMAT_VERSION = 1;

// 指標の並び。API（GET /users/:id/kizuna）と同じ順にして、デッキ詳細ページと同じ図にする
export const METRIC_ORDER = ["loyalty", "devotion", "care", "days", "trust", "narrative"] as const;

// 舞台の分類の表示名。utils/kizuna.ts の試算（OFFICIAL_STAGES など）の名前と揃える
export const STAGE_LABELS: Record<string, string> = {
  official_large: "大型大会",
  city_league: "シティリーグ",
  trainers_league: "トレーナーズリーグ",
  gym_battle: "ジムバトル",
  official_self_hosted: "公認自主イベント",
  classroom: "教室・体験会",
  official_unknown: "公式イベント",
  tonamel: "Tonamelの大会",
  unofficial: "自主大会",
  freeform: "自由形式の対戦",
};

const EXPORT_FILE_PATTERN = /^kizuna-.*\.json(\.gz)?$/;

// 書き出しファイルの形（使う項目だけ）
type RawExport = {
  format_version: number;
  exported_at: string;
  revision?: string;
  failed_users?: number;
  params?: { stage_scores?: Record<string, number> };
  users: {
    id: string;
    decks: {
      id: string;
      created_at: string;
      archived: boolean;
      sprites?: { id: string; position: number }[];
      aggregate: {
        event_day_count: number;
        stage_counts: Record<string, number> | null;
        match_memo_count: number;
        match_memo_length: number;
        deck_code_count: number;
        eve_code_count: number;
        match_count: number;
        wins: number;
      };
      level: number;
      metrics: Record<string, { value: number; points: number; max_points: number }>;
    }[];
  }[];
};

export type LoadResult =
  | { ok: true; data: DevKizunaExport }
  | { ok: false; reason: string };

/*
 * 読むファイルを決める。env に指定があればそれ、無ければ dir の kizuna-*.json(.gz) のうち
 * 更新日時がいちばん新しいもの。見つからなければ null。
 */
export async function resolveExportPath(
  env: string | undefined,
  dir: string = homedir(),
): Promise<string | null> {
  if (env) return env;

  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return null;
  }

  let newest: { path: string; mtime: number } | null = null;
  for (const name of names) {
    if (!EXPORT_FILE_PATTERN.test(name)) continue;
    const path = join(dir, name);
    const info = await stat(path);
    if (!info.isFile()) continue;
    if (!newest || info.mtimeMs > newest.mtime) {
      newest = { path, mtime: info.mtimeMs };
    }
  }
  return newest?.path ?? null;
}

// いちばん格の高い舞台の分類。同じ格どうしは名前順で先のもの（表示が揺れないように）
export function topStageOf(
  stageCounts: Record<string, number>,
  stageScores: Record<string, number>,
): string | null {
  let best: { kind: string; score: number } | null = null;
  for (const [kind, count] of Object.entries(stageCounts)) {
    if (count <= 0) continue;
    // 未知の分類は自由形式と同じ扱い（core-apiserver の KizunaStageScore と同じ）
    const score = stageScores[kind] ?? stageScores.freeform ?? 0;
    if (!best || score > best.score || (score === best.score && kind < best.kind)) {
      best = { kind, score };
    }
  }
  return best ? best.kind : null;
}

// 書き出しファイルの中身を画面用に詰め替える
export function toDevKizunaExport(raw: RawExport, path: string): DevKizunaExport {
  const stageScores = raw.params?.stage_scores ?? {};

  const decks: DevKizunaDeck[] = [];
  for (const user of raw.users ?? []) {
    for (const deck of user.decks ?? []) {
      const a = deck.aggregate;
      const stageCounts = a.stage_counts ?? {};
      const topStage = topStageOf(stageCounts, stageScores);

      const metrics: DevKizunaMetric[] = METRIC_ORDER.map((key) => {
        const m = deck.metrics?.[key];
        return {
          key,
          value: m?.value ?? 0,
          points: m?.points ?? 0,
          max_points: m?.max_points ?? 0,
        };
      });

      decks.push({
        userId: user.id,
        deckId: deck.id,
        // 書き出し中に作られたデッキは Go のゼロ値（0001-01-01）が入る
        createdAt: deck.created_at && !deck.created_at.startsWith("0001-") ? deck.created_at.slice(0, 10) : "",
        archived: deck.archived,
        sprites: deck.sprites ?? [],
        level: deck.level,
        metrics,
        matchCount: a.match_count,
        wins: a.wins,
        eventDayCount: a.event_day_count,
        deckCodeCount: a.deck_code_count,
        eveCodeCount: a.eve_code_count,
        matchMemoCount: a.match_memo_count,
        matchMemoLength: a.match_memo_length,
        stageCounts,
        topStage: topStage ? (STAGE_LABELS[topStage] ?? topStage) : null,
      });
    }
  }

  return {
    path,
    exportedAt: raw.exported_at,
    revision: raw.revision ?? "",
    failedUsers: raw.failed_users ?? 0,
    userCount: raw.users?.length ?? 0,
    decks,
  };
}

export function parseExport(buffer: Buffer, path: string): LoadResult {
  let raw: RawExport;
  try {
    const text = path.endsWith(".gz") ? gunzipSync(buffer).toString("utf8") : buffer.toString("utf8");
    raw = JSON.parse(text) as RawExport;
  } catch (e) {
    return { ok: false, reason: `${path} を読めませんでした（${e instanceof Error ? e.message : String(e)}）` };
  }

  if (raw.format_version !== SUPPORTED_FORMAT_VERSION) {
    return {
      ok: false,
      reason: `${path} の形式の版(${raw.format_version})に対応していません（対応: ${SUPPORTED_FORMAT_VERSION}）`,
    };
  }

  return { ok: true, data: toDevKizunaExport(raw, path) };
}

export async function loadKizunaExport(): Promise<LoadResult> {
  const path = await resolveExportPath(process.env.KIZUNA_EXPORT_PATH);
  if (!path) {
    return {
      ok: false,
      reason:
        "書き出しファイルが見つかりません。環境変数 KIZUNA_EXPORT_PATH で指定するか、ホームディレクトリに kizuna-*.json.gz を置いてください。",
    };
  }

  let buffer: Buffer;
  try {
    buffer = await readFile(path);
  } catch (e) {
    return { ok: false, reason: `${path} を開けませんでした（${e instanceof Error ? e.message : String(e)}）` };
  }

  return parseExport(buffer, path);
}
