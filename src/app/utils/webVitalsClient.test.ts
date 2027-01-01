// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { INPMetricWithAttribution } from "web-vitals/attribution";

import type { InpReport } from "@app/utils/webVitalsReport";

vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));
// web-vitals の本体は読み込まない(jsdom には PerformanceObserver の event が無い)。onINP は引数で差し替える
vi.mock("web-vitals/attribution", () => ({ onINP: vi.fn() }));

const { buildInpReport, describeInteractionTarget, resetInpReportingForTest, startInpReporting } =
  await import("@app/utils/webVitalsClient");

function metric(overrides: { id?: string; value?: number; target?: string } = {}): INPMetricWithAttribution {
  const value = overrides.value ?? 264;
  return {
    name: "INP",
    id: overrides.id ?? "v5-1-1",
    value,
    delta: value,
    rating: value > 500 ? "poor" : value > 200 ? "needs-improvement" : "good",
    navigationType: "navigate",
    navigationId: 1,
    entries: [],
    attribution: {
      interactionTarget: overrides.target ?? "nav>a /records\n記録一覧",
      interactionTime: 812.4,
      interactionType: "pointer",
      nextPaintTime: 1076,
      processedEventEntries: [],
      inputDelay: 200.6,
      processingDuration: 40.2,
      presentationDelay: 23.1,
      loadState: "dom-interactive",
      longAnimationFrameEntries: [],
    },
  } as INPMetricWithAttribution;
}

describe("describeInteractionTarget", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("下部ナビのリンクは、領域・種類・行き先と、見出しの文字を出す", () => {
    document.body.innerHTML = `<nav><a href="/records"><span id="t">記録一覧</span></a></nav>`;
    expect(describeInteractionTarget(document.getElementById("t"))).toBe("nav>a /records\n記録一覧");
  });

  it("リンクの行き先の ID は置き換える(利用者の記録・デッキの ID を送らない)", () => {
    document.body.innerHTML = `<main><a id="t" href="/decks/01KX24XHWG6VSPYQW3ZXR786PP?tab=1" aria-label="デッキの詳細を見る">x</a></main>`;
    expect(describeInteractionTarget(document.getElementById("t"))).toBe(
      "main>a /decks/[id]\nデッキの詳細を見る",
    );
  });

  it("モーダルの中のタブは dialog と role を出す", () => {
    document.body.innerHTML = `<main></main><div role="dialog"><button role="tab"><b id="t">BO1</b></button></div>`;
    expect(describeInteractionTarget(document.getElementById("t"))).toBe("dialog>button[tab]\nBO1");
  });

  it("入力欄は種類だけを出し、中身は出さない", () => {
    document.body.innerHTML = `<main><input id="t" type="text" value="相手は先攻で事故っていた" aria-label="対戦のメモ" /></main>`;
    expect(describeInteractionTarget(document.getElementById("t"))).toBe("main>input[text]\n");
    document.body.innerHTML = `<main><textarea id="t">相手は先攻で事故っていた</textarea></main>`;
    expect(describeInteractionTarget(document.getElementById("t"))).toBe("main>textarea\n");
  });

  it("見出しは 24 文字で切り、空白をまとめる", () => {
    document.body.innerHTML = `<main><button id="t">  ${"あ".repeat(10)}\n   ${"い".repeat(30)} </button></main>`;
    const label = describeInteractionTarget(document.getElementById("t"))?.split("\n")[1] ?? "";
    expect(label).toBe("あ".repeat(10) + " " + "い".repeat(13));
  });

  it("外部リンクはホストだけを出す", () => {
    document.body.innerHTML = `<footer><a id="t" href="https://x.com/vsrecorder_mobi?ref=abc">X</a></footer>`;
    expect(describeInteractionTarget(document.getElementById("t"))).toBe("footer>a x.com\nX");
  });

  it("文字のノードは親の要素で見る。要素が無ければ既定に任せる", () => {
    document.body.innerHTML = `<main><button id="t">保存</button></main>`;
    expect(describeInteractionTarget(document.getElementById("t")!.firstChild)).toBe("main>button\n保存");
    expect(describeInteractionTarget(null)).toBeUndefined();
  });
});

describe("buildInpReport", () => {
  it("値を丸め、押した要素を target と label に分ける", () => {
    const report = buildInpReport(metric(), { page: "/", path: "/records", standalone: true, memory: 4, cores: 8 });
    expect(report).toEqual({
      id: "v5-1-1",
      value: 264,
      rating: "needs-improvement",
      nav: "navigate",
      page: "/",
      path: "/records",
      target: "nav>a /records",
      label: "記録一覧",
      type: "pointer",
      loadState: "dom-interactive",
      time: 812,
      delay: 201,
      proc: 40,
      pres: 23,
      standalone: true,
      memory: 4,
      cores: 8,
    });
  });

  it("いちばん長かったスクリプトは、呼び出し元とファイル名だけを残す", () => {
    const m = metric();
    m.attribution.longestScript = {
      entry: {
        invoker: "MessagePort.onmessage",
        sourceURL: "https://vsrecorder.mobi/_next/static/chunks/5736-13ed7e51d6b565ca.js?dpl=1",
      } as PerformanceScriptTiming,
      subpart: "input-delay",
      intersectingDuration: 180,
    };
    m.attribution.totalScriptDuration = 180.4;
    const report = buildInpReport(m, { page: "/", path: "/", standalone: false });
    expect(report.longest).toBe("MessagePort.onmessage|5736-13ed7e51d6b565ca.js");
    expect(report.longestPart).toBe("input-delay");
    expect(report.script).toBe(180);
    expect(report).not.toHaveProperty("memory");
  });

  it("読み込んだスクリプトそのものの実行は、呼び出し元を script と書く", () => {
    const m = metric();
    m.attribution.longestScript = {
      entry: {
        invoker: "https://vsrecorder.mobi/_next/static/chunks/webpack-88c8f251279d9ee5.js",
        sourceURL: "https://vsrecorder.mobi/_next/static/chunks/webpack-88c8f251279d9ee5.js",
      } as PerformanceScriptTiming,
      subpart: "input-delay",
      intersectingDuration: 250,
    };
    const report = buildInpReport(m, { page: "/", path: "/", standalone: false });
    expect(report.longest).toBe("script|webpack-88c8f251279d9ee5.js");
  });
});

describe("startInpReporting", () => {
  let callback: (metric: INPMetricWithAttribution) => void;
  let send: ReturnType<typeof vi.fn<(report: InpReport) => void>>;
  let visibility: DocumentVisibilityState;

  const hide = () => {
    visibility = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
  };
  const show = () => {
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
  };

  beforeEach(() => {
    resetInpReportingForTest();
    visibility = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    window.history.replaceState(null, "", "/");
    send = vi.fn<(report: InpReport) => void>();
    const onINP = vi.fn((cb: (metric: INPMetricWithAttribution) => void) => {
      callback = cb;
    });
    startInpReporting({ onINP: onINP as never, send });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("操作があっても、ページが隠れるまでは送らない", () => {
    callback(metric());
    expect(send).not.toHaveBeenCalled();

    hide();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].value).toBe(264);
  });

  it("操作のときに開いていたページを path に、読み込んだページを page に入れる", () => {
    window.history.pushState(null, "", "/records/01M2JNEXADE0QA7N7RAGNXV7H8");
    callback(metric());
    window.history.pushState(null, "", "/decks");

    hide();
    expect(send.mock.calls[0][0].page).toBe("/");
    expect(send.mock.calls[0][0].path).toBe("/records/[id]");
  });

  it("同じ値は 2 度送らない。より遅い操作が出たら、次に隠れたときに送り直す", () => {
    callback(metric({ value: 120 }));
    hide();
    show();
    hide();
    expect(send).toHaveBeenCalledTimes(1);

    show();
    callback(metric({ value: 480 }));
    hide();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0].value).toBe(480);
  });

  it("隠れたあとに最後の操作が知らされても取りこぼさない", () => {
    callback(metric({ value: 120 }));
    hide();
    callback(metric({ value: 300 }));
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0].value).toBe(300);
  });

  it("操作が無ければ何も送らない", () => {
    hide();
    window.dispatchEvent(new Event("pagehide"));
    expect(send).not.toHaveBeenCalled();
  });
});
