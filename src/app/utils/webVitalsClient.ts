/*
 * 実利用者の INP を測って送る(画面側)。経緯と送る中身は utils/webVitalsReport を参照。
 *
 * このファイルは web-vitals を読み込むので、WebVitalsReporter が読み込み後に動的に取り込む
 * (最初に読む JS に足さない。読み込み直後の処理を増やすと、測りたい INP そのものを悪くする)。
 * 取り込む前の操作も、ブラウザが控えている分(Event Timing の buffered)から拾われる。
 */
import { sendGAEvent } from "@next/third-parties/google";
import { onINP, type INPMetricWithAttribution } from "web-vitals/attribution";

import { VITALS_ENDPOINT, normalizeVitalsPath, type InpReport } from "@app/utils/webVitalsReport";

// ---------------------------------------------------------------------------
// 押した要素を、あとで読んで分かる短い名前にする
// ---------------------------------------------------------------------------
//
// web-vitals の既定はクラス名を並べたセレクタだが、Tailwind のクラスは長く、100 文字の上限で
// 1 要素ぶんも収まらない。ここでは「どの領域の・どの種類の部品か」と、リンクなら行き先を出す。
//   例: "nav>a /records"、"dialog>button[tab]"、"main>input[text]"

const ACTIONABLE = "a[href],button,[role],input,select,textarea,summary,label";

// 外側から順に見る。モーダル・メニューは main の外(ポータル)に出るので先に判定する
const REGIONS: ReadonlyArray<[selector: string, name: string]> = [
  ['[role="dialog"]', "dialog"],
  ['[role="menu"]', "menu"],
  ['[role="listbox"]', "listbox"],
  ["nav", "nav"],
  ["header", "header"],
  ["footer", "footer"],
  ["main", "main"],
];

// 見出しを取ってよい部品。入力欄(中身が利用者の書いた文)からは取らない
const LABELED = 'a,button,summary,[role="button"],[role="tab"],[role="menuitem"],[role="option"],[role="radio"],[role="switch"],[role="checkbox"]';

const TARGET_SEPARATOR = "\n";

export function describeInteractionTarget(node: Node | null): string | undefined {
  const start = node instanceof Element ? node : (node?.parentElement ?? null);
  if (!start) return undefined;

  const element = start.closest(ACTIONABLE) ?? start;
  const tag = element.tagName.toLowerCase();
  const role = element.getAttribute("role");
  const inputType = element instanceof HTMLInputElement ? element.type : "";
  const kind = role || inputType;

  const region = REGIONS.find(([selector]) => element.closest(selector))?.[1] ?? "body";

  let target = `${region}>${tag}${kind ? `[${kind}]` : ""}`;
  const href = element.getAttribute("href");
  if (tag === "a" && href) {
    // 外部リンクは行き先のホストだけ(クエリに何が入っているか分からないため)
    target += " " + (/^https?:\/\//.test(href) ? hostOf(href) : normalizeVitalsPath(href));
  }

  const label = element.matches(LABELED)
    ? (element.getAttribute("aria-label") || element.textContent || "").replace(/\s+/g, " ").trim().slice(0, 24)
    : "";

  return target + TARGET_SEPARATOR + label;
}

function fileNameOf(url: string): string {
  return url.split(/[?#]/)[0].split("/").pop() ?? "";
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "external";
  }
}

// ---------------------------------------------------------------------------
// 送る中身の組み立て
// ---------------------------------------------------------------------------

type ReportContext = {
  page: string;
  path: string;
  standalone: boolean;
  memory?: number;
  cores?: number;
};

export function buildInpReport(metric: INPMetricWithAttribution, context: ReportContext): InpReport {
  const a = metric.attribution;
  const [target = "", label = ""] = (a.interactionTarget ?? "").split(TARGET_SEPARATOR);

  const report: InpReport = {
    id: metric.id,
    value: Math.round(metric.value),
    rating: metric.rating,
    nav: metric.navigationType,
    page: context.page,
    path: context.path,
    target,
    label,
    type: a.interactionType ?? "",
    loadState: a.loadState,
    time: Math.round(a.interactionTime ?? 0),
    delay: Math.round(a.inputDelay),
    proc: Math.round(a.processingDuration),
    pres: Math.round(a.presentationDelay),
    standalone: context.standalone,
  };

  if (a.totalScriptDuration !== undefined) report.script = Math.round(a.totalScriptDuration);
  if (a.totalStyleAndLayoutDuration !== undefined) report.layout = Math.round(a.totalStyleAndLayoutDuration);
  if (a.totalPaintDuration !== undefined) report.paint = Math.round(a.totalPaintDuration);
  if (a.longestScript) {
    const { entry, subpart } = a.longestScript;
    // 呼び出し元(例: MessagePort.onmessage、TimerHandler:setTimeout)と、ファイル名だけを残す
    // (チャンクの名前で、どの部品の処理かの手がかりになる)。
    // 読み込んだスクリプトそのものの実行では、呼び出し元が URL になるので「script」と書く
    const source = fileNameOf(entry.sourceURL || "");
    const invoker = /^https?:\/\//.test(entry.invoker) ? "script" : entry.invoker;
    report.longest = `${invoker}|${source}`.slice(0, 80);
    report.longestPart = subpart;
  }
  if (context.memory !== undefined) report.memory = context.memory;
  if (context.cores !== undefined) report.cores = context.cores;

  return report;
}

// ---------------------------------------------------------------------------
// 計測の開始
// ---------------------------------------------------------------------------

type Deps = {
  onINP: typeof onINP;
  send: (report: InpReport) => void;
};

function sendReport(report: InpReport): void {
  const body = JSON.stringify(report);
  try {
    // ページを離れる瞬間に送るので sendBeacon(離れたあとも届く)。使えない・断られたら keepalive の fetch
    if (!navigator.sendBeacon?.(VITALS_ENDPOINT, body)) {
      void fetch(VITALS_ENDPOINT, { method: "POST", body, keepalive: true }).catch(() => {});
    }
  } catch {
    // 計測の失敗で画面を止めない
  }

  // GA4 にも同じ値を送る(見出しの文字は送らない)。GA のタグが入っていない環境では何もしない
  if (Array.isArray((window as { dataLayer?: unknown }).dataLayer)) {
    sendGAEvent("event", "web_vitals_inp", {
      value: report.value,
      metric_id: report.id,
      metric_rating: report.rating,
      inp_page: report.page,
      inp_path: report.path,
      inp_target: report.target,
      inp_type: report.type,
      inp_load_state: report.loadState,
      inp_time: report.time,
      inp_delay: report.delay,
      inp_proc: report.proc,
      inp_pres: report.pres,
    });
  }
}

function landingPath(): string {
  const entry = performance.getEntriesByType("navigation")[0];
  try {
    return entry ? new URL(entry.name).pathname : window.location.pathname;
  } catch {
    return window.location.pathname;
  }
}

let started = false;

/*
 * INP の計測を始める。ページにつき 1 回だけ効く(web-vitals に解除の手段が無いため、2 回目以降は何もしない)。
 *
 * INP は「その表示の間でいちばん遅かった操作」なので、値が決まるのはページを離れるとき。
 * ただ、そのときの URL は遅かった操作の画面とは限らない(画面遷移はページを読み込み直さない)。
 * そこで、より遅い操作が出るたびに知らせてもらい(reportAllChanges)、その時点のパスを控えておき、
 * 送るのはページが隠れたときだけにする。
 */
export function startInpReporting(deps: Deps = { onINP, send: sendReport }): void {
  if (started) return;
  started = true;

  const page = normalizeVitalsPath(landingPath());
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const memory = typeof nav.deviceMemory === "number" ? nav.deviceMemory : undefined;
  const cores = typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : undefined;

  let latest: { metric: INPMetricWithAttribution; path: string } | null = null;
  // 表示ごとの ID → 送り済みの値。同じ値を 2 度送らない
  const sent = new Map<string, number>();

  const flush = () => {
    if (!latest) return;
    const { metric, path } = latest;
    if (sent.get(metric.id) === metric.value) return;
    sent.set(metric.id, metric.value);
    deps.send(buildInpReport(metric, { page, path, standalone, memory, cores }));
  };

  deps.onINP(
    (metric) => {
      latest = { metric, path: normalizeVitalsPath(window.location.pathname) };
      // 隠れる瞬間に web-vitals が最後の操作を数え直して知らせてくることがある。
      // 下の自分の visibilitychange が先に走っていた場合に取りこぼさないよう、ここでも送る
      if (document.visibilityState === "hidden") flush();
    },
    { reportAllChanges: true, generateTarget: describeInteractionTarget },
  );

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  // visibilitychange が来ないまま離れるブラウザのための保険
  window.addEventListener("pagehide", flush);
}

// テスト用: 「開始済み」の印を戻す
export function resetInpReportingForTest(): void {
  started = false;
}
