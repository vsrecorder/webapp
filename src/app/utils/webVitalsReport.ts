/*
 * 実利用者の INP(押してから画面が変わるまでの時間)を集めるための、送る中身の形と検査。
 *
 * 経緯(2027-01-02): Search Console の「INP 200ms 超(モバイル)」は 28 日間の集計で、
 * どの画面の・どの操作が遅かったかは分からない。手元の計測では「読み込み直後のタップ」だけが
 * 遅かったが、実利用者でもそうなのかを確かめる手段が無かった。
 * 画面から /api/vitals へ 1 行ずつ送り、サーバのログ(journald)に残して読む。
 *
 * 送る側(utils/webVitalsClient)と受ける側(api/vitals)の両方がこのファイルを使う。
 * ブラウザの API には触れない(サーバでも読み込むため)。
 */

export const VITALS_ENDPOINT = "/api/vitals";

// 受け取る本文の上限。組み立てた本文は 600 バイトほどなので、これを超えるものは画面が送ったものではない
export const VITALS_MAX_BODY_BYTES = 2048;

export type InpRating = "good" | "needs-improvement" | "poor";

export type InpReport = {
  // ページの表示ごとの ID。同じ表示から、より遅い操作が出るたびに届くことがあるので、
  // 集計は id ごとに value の最大を取る
  id: string;
  // INP(ミリ秒)
  value: number;
  rating: InpRating;
  // ページの開き方(navigate・reload・back-forward・back-forward-cache・prerender・restore)
  nav: string;
  // 読み込んだページ。Search Console(CrUX)が数える URL はこちら。ID は [id] に丸める
  page: string;
  // その操作のときに開いていたページ(読み込んだあと、画面遷移で移った先)
  path: string;
  // 押した要素(describeInteractionTarget の形)
  target: string;
  // 押した要素の見出し(ボタン・リンクの文字)。入力欄の中身は入れない
  label: string;
  // pointer(タップ)か keyboard(打鍵)か
  type: string;
  // そのときの読み込みの段階(loading・dom-interactive・dom-content-loaded・complete)
  loadState: string;
  // 読み込みの開始から、その操作までの時間(ミリ秒)
  time: number;
  // 内訳(ミリ秒): 処理が始まるまでの待ち・処理・描画
  delay: number;
  proc: number;
  pres: number;
  // 内訳(ミリ秒): スクリプト・スタイルとレイアウト・描画(Long Animation Frames がある端末だけ)
  script?: number;
  layout?: number;
  paint?: number;
  // いちばん長かったスクリプト(呼び出し元とファイル名)と、それが内訳のどこで動いたか
  longest?: string;
  longestPart?: string;
  // ホーム画面に追加したアプリとして開いているか
  standalone: boolean;
  // 端末のメモリ(GB、Chrome だけ)と CPU の数。遅い端末の見分けに使う
  memory?: number;
  cores?: number;
};

// ---------------------------------------------------------------------------
// ページのパスを、集計の軸にできる形に丸める
// ---------------------------------------------------------------------------

const MAX_PATH_LENGTH = 80;

// 大会・記録・デッキなどの ID と日付を [id]・[date] に置き換える。
// そのまま残すと集計の軸が 1 件ずつに割れるうえ、利用者の記録・デッキの ID をログに並べることになる
export function normalizeVitalsPath(pathname: string): string {
  const path = pathname.split(/[?#]/)[0] ?? "";
  const segments = path.split("/").map((segment) => {
    if (segment === "") return segment;
    if (/^\d{4}-\d{2}(-\d{2})?$/.test(segment)) return "[date]";
    if (/^\d+$/.test(segment)) return "[id]";
    // ULID(26 文字)・Firebase の uid(28 文字)・デッキコードなど。英字だけの語(championsleagues など)は残す
    if (segment.length >= 6 && /\d/.test(segment) && /^[0-9A-Za-z_-]+$/.test(segment)) return "[id]";
    return segment;
  });
  const normalized = segments.join("/") || "/";
  return normalized.slice(0, MAX_PATH_LENGTH);
}

// ---------------------------------------------------------------------------
// 受け取った本文の検査
// ---------------------------------------------------------------------------
//
// /api/vitals は誰でも叩けるので、届いたものをそのままログに書かない。
// 形の合う項目だけを、長さと範囲を切ってから残す。

const RATINGS: readonly InpRating[] = ["good", "needs-improvement", "poor"];
const NAVIGATION_TYPES = [
  "navigate",
  "reload",
  "back-forward",
  "back-forward-cache",
  "prerender",
  "restore",
  "soft-navigation",
];
const INTERACTION_TYPES = ["pointer", "keyboard"];
const LOAD_STATES = ["loading", "dom-interactive", "dom-content-loaded", "complete"];
const SUBPARTS = ["input-delay", "processing-duration", "presentation-delay"];

// 1 回の操作が 1 分を超えることは無い。これより大きい値は壊れた値として切る
const MAX_DURATION_MS = 60_000;
// 読み込みからの経過。開きっぱなしのタブもあるので 1 日まで
const MAX_ELAPSED_MS = 86_400_000;

function text(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  // 制御文字(改行を含む)を落とす。ログは 1 行 1 件で読むので、行を割らせない
  return value
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ")
    .trim()
    .slice(0, maxLength);
}

function oneOf(value: unknown, allowed: readonly string[]): string {
  return typeof value === "string" && allowed.includes(value) ? value : "";
}

function duration(value: unknown, max: number = MAX_DURATION_MS): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return Math.min(Math.round(value), max);
}

export function sanitizeInpReport(input: unknown): InpReport | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;

  const id = typeof raw.id === "string" && /^[\w.-]{1,48}$/.test(raw.id) ? raw.id : "";
  const value = duration(raw.value);
  const rating = oneOf(raw.rating, RATINGS) as InpRating | "";
  if (!id || value === undefined || !rating) return null;

  const report: InpReport = {
    id,
    value,
    rating,
    nav: oneOf(raw.nav, NAVIGATION_TYPES),
    page: normalizeVitalsPath(text(raw.page, 200)),
    path: normalizeVitalsPath(text(raw.path, 200)),
    target: text(raw.target, 80),
    label: text(raw.label, 24),
    type: oneOf(raw.type, INTERACTION_TYPES),
    loadState: oneOf(raw.loadState, LOAD_STATES),
    time: duration(raw.time, MAX_ELAPSED_MS) ?? 0,
    delay: duration(raw.delay) ?? 0,
    proc: duration(raw.proc) ?? 0,
    pres: duration(raw.pres) ?? 0,
    standalone: raw.standalone === true,
  };

  const script = duration(raw.script);
  if (script !== undefined) report.script = script;
  const layout = duration(raw.layout);
  if (layout !== undefined) report.layout = layout;
  const paint = duration(raw.paint);
  if (paint !== undefined) report.paint = paint;
  const longest = text(raw.longest, 80);
  if (longest) report.longest = longest;
  const longestPart = oneOf(raw.longestPart, SUBPARTS);
  if (longestPart) report.longestPart = longestPart;
  const memory = typeof raw.memory === "number" && raw.memory > 0 && raw.memory <= 64 ? raw.memory : undefined;
  if (memory !== undefined) report.memory = memory;
  const cores = duration(raw.cores, 256);
  if (cores) report.cores = cores;

  return report;
}

// ---------------------------------------------------------------------------
// 端末の大まかな種類
// ---------------------------------------------------------------------------

export type VitalsDevice = {
  os: "android" | "ios" | "other";
  // Search Console(CrUX)の「モバイル」に数えられる、Android の Chrome か。
  // アプリ内ブラウザ(WebView)と、Chrome を土台にした別のブラウザは数えられない
  crux: boolean;
};

export function classifyVitalsDevice(userAgent: string | null | undefined): VitalsDevice {
  const ua = userAgent ?? "";
  const os = /Android/.test(ua) ? "android" : /iPhone|iPad|iPod/.test(ua) ? "ios" : "other";
  const crux =
    os === "android" &&
    /Chrome\//.test(ua) &&
    !/; wv\)/.test(ua) &&
    !/SamsungBrowser|EdgA|OPR\/|Firefox|YaBrowser|DuckDuckGo/.test(ua);
  return { os, crux };
}
