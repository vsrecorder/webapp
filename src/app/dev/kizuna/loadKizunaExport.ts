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
 * 読む候補のファイルを、読む順に返す。env に指定があればそれだけ。無ければ dir の
 * kizuna-*.json(.gz) を更新日時の新しい順に返す（いちばん新しいものが転送の途中などで
 * 読めなければ、次に新しいものを読むため）。
 *
 * 調べられないファイル（リンク先の無いシンボリックリンク・権限で読めない・一覧を取った直後に
 * 消えた）は飛ばす。ここで例外を投げると、ページが案内文ではなくエラー画面になる。
 */
export async function resolveExportCandidates(
  env: string | undefined,
  dir: string = homedir(),
): Promise<string[]> {
  if (env) return [env];

  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }

  const files: { path: string; mtime: number }[] = [];
  for (const name of names) {
    if (!EXPORT_FILE_PATTERN.test(name)) continue;
    const path = join(dir, name);
    try {
      const info = await stat(path);
      if (info.isFile()) files.push({ path, mtime: info.mtimeMs });
    } catch {
      continue;
    }
  }

  // 同じ更新日時は名前の新しい順（kizuna-YYYYMMDD の日付が新しいほうを先に）
  files.sort((a, b) => b.mtime - a.mtime || (a.path < b.path ? 1 : a.path > b.path ? -1 : 0));
  return files.map((f) => f.path);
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

// 書き出し日時の表示。サーバ側で決まった書式（YYYY/MM/DD HH:mm、日本時間）にする
export function formatExportedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const jst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${jst.getUTCFullYear()}/${pad(jst.getUTCMonth() + 1)}/${pad(jst.getUTCDate())} ${pad(jst.getUTCHours())}:${pad(jst.getUTCMinutes())}`;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// 詰め替えの前に、必要な項目がそろっているかを確かめる。足りなければ理由を返す
function shapeError(raw: unknown): string | null {
  if (!isObject(raw)) return "中身が書き出しファイルの形ではありません";
  if (!Array.isArray(raw.users)) return "users がありません";
  for (const user of raw.users) {
    if (!isObject(user) || typeof user.id !== "string" || !Array.isArray(user.decks)) {
      return "users の形が違います";
    }
    for (const deck of user.decks) {
      if (!isObject(deck) || typeof deck.id !== "string" || !isObject(deck.aggregate) || typeof deck.level !== "number") {
        return `デッキの形が違います（ユーザー ${user.id}）`;
      }
    }
  }
  return null;
}

// 書き出しファイルの中身を画面用に詰め替える
export function toDevKizunaExport(raw: RawExport, path: string): DevKizunaExport {
  // 舞台の格が無いファイルでは、最高の舞台を決めない（格が全部0だと名前順で決まってしまう）
  const stageScores = raw.params?.stage_scores;

  const decks: DevKizunaDeck[] = [];
  for (const user of raw.users ?? []) {
    for (const deck of user.decks ?? []) {
      const a = deck.aggregate;
      const stageCounts = a.stage_counts ?? {};
      const topStage = stageScores ? topStageOf(stageCounts, stageScores) : null;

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
        matchCount: a.match_count ?? 0,
        wins: a.wins ?? 0,
        eventDayCount: a.event_day_count ?? 0,
        deckCodeCount: a.deck_code_count ?? 0,
        eveCodeCount: a.eve_code_count ?? 0,
        matchMemoCount: a.match_memo_count ?? 0,
        matchMemoLength: a.match_memo_length ?? 0,
        stageCounts,
        topStage: topStage ? (STAGE_LABELS[topStage] ?? topStage) : null,
      });
    }
  }

  return {
    path,
    exportedAt: raw.exported_at,
    exportedAtLabel: formatExportedAt(raw.exported_at),
    skipped: [],
    revision: raw.revision ?? "",
    failedUsers: raw.failed_users ?? 0,
    userCount: raw.users?.length ?? 0,
    decks,
  };
}

/*
 * ファイルの中身を読む。壊れたファイル・形の違うファイルは例外にせず理由を返す
 * （例外にするとページが案内文ではなくエラー画面になる）。
 */
export function parseExport(buffer: Buffer, path: string): LoadResult {
  const fail = (detail: string): LoadResult => ({ ok: false, reason: `${path} を読めませんでした（${detail}）` });

  try {
    const text = path.endsWith(".gz") ? gunzipSync(buffer).toString("utf8") : buffer.toString("utf8");
    const raw: unknown = JSON.parse(text);

    if (isObject(raw) && raw.format_version !== SUPPORTED_FORMAT_VERSION) {
      return {
        ok: false,
        reason: `${path} の形式の版(${String(raw.format_version)})に対応していません（対応: ${SUPPORTED_FORMAT_VERSION}）`,
      };
    }
    const error = shapeError(raw);
    if (error) return fail(error);

    return { ok: true, data: toDevKizunaExport(raw as RawExport, path) };
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
}

/*
 * 候補を新しい順に読み、最初に読めたものを返す。より新しいのに読めなかったファイルは
 * skipped に入れて画面に出す（転送の途中のファイルで、前の正しいファイルまで見えなくならないように）。
 */
export async function loadKizunaExport(
  env: string | undefined = process.env.KIZUNA_EXPORT_PATH,
  dir?: string,
): Promise<LoadResult> {
  const candidates = await resolveExportCandidates(env, dir);
  if (candidates.length === 0) {
    return {
      ok: false,
      reason:
        "書き出しファイルが見つかりません。環境変数 KIZUNA_EXPORT_PATH で指定するか、ホームディレクトリに kizuna-*.json.gz を置いてください。",
    };
  }

  const skipped: { path: string; reason: string }[] = [];
  for (const path of candidates) {
    let result: LoadResult;
    try {
      result = parseExport(await readFile(path), path);
    } catch (e) {
      result = { ok: false, reason: `${path} を開けませんでした（${e instanceof Error ? e.message : String(e)}）` };
    }

    if (result.ok) {
      return { ok: true, data: { ...result.data, skipped } };
    }
    skipped.push({ path, reason: result.reason });
  }

  // どれも読めなかった。いちばん新しいファイルの理由を出し、他は件数だけ添える
  const rest = skipped.length > 1 ? `（ほかに読めなかったファイルが ${skipped.length - 1} 件）` : "";
  return { ok: false, reason: skipped[0].reason + rest };
}
