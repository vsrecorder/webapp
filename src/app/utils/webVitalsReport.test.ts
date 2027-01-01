import { describe, expect, it } from "vitest";

import {
  classifyVitalsDevice,
  normalizeVitalsPath,
  sanitizeInpReport,
} from "@app/utils/webVitalsReport";

describe("normalizeVitalsPath", () => {
  it("ID と日付を置き換え、ページの種類だけを残す", () => {
    expect(normalizeVitalsPath("/")).toBe("/");
    expect(normalizeVitalsPath("/records")).toBe("/records");
    expect(normalizeVitalsPath("/records/01M2JNEXADE0QA7N7RAGNXV7H8")).toBe("/records/[id]");
    expect(normalizeVitalsPath("/decks/01KX24XHWG6VSPYQW3ZXR786PP")).toBe("/decks/[id]");
    expect(normalizeVitalsPath("/cityleague_results/1170083")).toBe("/cityleague_results/[id]");
    expect(normalizeVitalsPath("/cityleague_results/dates/2026-12-29")).toBe(
      "/cityleague_results/dates/[date]",
    );
    expect(normalizeVitalsPath("/users/report/2026-12")).toBe("/users/report/[date]");
    expect(normalizeVitalsPath("/cityleague_results/years/2026")).toBe("/cityleague_results/years/[id]");
  });

  it("英字だけの語と短い語は残す", () => {
    expect(normalizeVitalsPath("/cityleague_results/championsleagues")).toBe(
      "/cityleague_results/championsleagues",
    );
    expect(normalizeVitalsPath("/users/opponent_decks")).toBe("/users/opponent_decks");
    expect(normalizeVitalsPath("/users/report/environments/m6")).toBe("/users/report/environments/m6");
  });

  it("クエリとハッシュは落とす", () => {
    expect(normalizeVitalsPath("/records?deck=01KX24XHWG6VSPYQW3ZXR786PP#top")).toBe("/records");
  });

  it("丸めた結果をもう一度通しても変わらない(受け口でも通すため)", () => {
    const once = normalizeVitalsPath("/records/01M2JNEXADE0QA7N7RAGNXV7H8");
    expect(normalizeVitalsPath(once)).toBe(once);
  });

  it("長すぎるパスは切る", () => {
    expect(normalizeVitalsPath("/" + "a".repeat(300)).length).toBe(80);
  });
});

const valid = {
  id: "v5-1767312000000-1234567890123",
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
  script: 180,
  layout: 12,
  paint: 8,
  longest: "MessagePort.onmessage|5736-13ed7e51d6b565ca.js",
  longestPart: "input-delay",
  standalone: true,
  memory: 4,
  cores: 8,
};

describe("sanitizeInpReport", () => {
  it("形の合う報告はそのまま通す", () => {
    expect(sanitizeInpReport(valid)).toEqual(valid);
  });

  it("オブジェクトでないもの・必須の項目が欠けたものは捨てる", () => {
    expect(sanitizeInpReport(null)).toBeNull();
    expect(sanitizeInpReport("INP")).toBeNull();
    expect(sanitizeInpReport([valid])).toBeNull();
    expect(sanitizeInpReport({ ...valid, id: "" })).toBeNull();
    expect(sanitizeInpReport({ ...valid, id: "a b" })).toBeNull();
    expect(sanitizeInpReport({ ...valid, value: "264" })).toBeNull();
    expect(sanitizeInpReport({ ...valid, value: -1 })).toBeNull();
    expect(sanitizeInpReport({ ...valid, value: Number.NaN })).toBeNull();
    expect(sanitizeInpReport({ ...valid, rating: "bad" })).toBeNull();
  });

  it("知らない項目は落とし、知らない値は空にする", () => {
    const report = sanitizeInpReport({
      ...valid,
      userId: "u1",
      nav: "teleport",
      type: "voice",
      loadState: "done",
      longestPart: "somewhere",
    });
    expect(report).not.toHaveProperty("userId");
    expect(report?.nav).toBe("");
    expect(report?.type).toBe("");
    expect(report?.loadState).toBe("");
    expect(report).not.toHaveProperty("longestPart");
  });

  it("文字は長さを切り、改行などの制御文字を落とす(ログを 1 行 1 件に保つ)", () => {
    const report = sanitizeInpReport({
      ...valid,
      target: "main>button\nweb_vitals {}" + "x".repeat(200),
      label: "あ".repeat(100),
      page: "/records/01M2JNEXADE0QA7N7RAGNXV7H8",
    });
    expect(report?.target).not.toMatch(/\n/);
    expect(report?.target.length).toBe(80);
    expect(report?.label.length).toBe(24);
    // 画面が丸め忘れても、受け口で丸める
    expect(report?.page).toBe("/records/[id]");
  });

  it("数値は丸め、大きすぎる値は上限で切る", () => {
    const report = sanitizeInpReport({ ...valid, value: 263.6, delay: 9e9, time: 9e12, cores: 100000 });
    expect(report?.value).toBe(264);
    expect(report?.delay).toBe(60_000);
    expect(report?.time).toBe(86_400_000);
    expect(report?.cores).toBe(256);
  });

  it("任意の項目は、無ければ出さない", () => {
    const { script, layout, paint, longest, longestPart, memory, cores, ...required } = valid;
    void [script, layout, paint, longest, longestPart, memory, cores];
    const report = sanitizeInpReport({ ...required, standalone: "yes" });
    expect(report).toEqual({ ...required, standalone: false });
  });
});

describe("classifyVitalsDevice", () => {
  it("Android の Chrome を、Search Console(CrUX)に数えられる端末とする", () => {
    expect(
      classifyVitalsDevice(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
      ),
    ).toEqual({ os: "android", crux: true });
  });

  it("アプリ内ブラウザと、Chrome を土台にした別のブラウザは数えない", () => {
    expect(
      classifyVitalsDevice(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36",
      ),
    ).toEqual({ os: "android", crux: false });
    expect(
      classifyVitalsDevice(
        "Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/140.0.0.0 Mobile Safari/537.36",
      ),
    ).toEqual({ os: "android", crux: false });
  });

  it("iPhone とそれ以外", () => {
    expect(
      classifyVitalsDevice(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1",
      ),
    ).toEqual({ os: "ios", crux: false });
    expect(classifyVitalsDevice("Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0.0.0")).toEqual({
      os: "other",
      crux: false,
    });
    expect(classifyVitalsDevice(null)).toEqual({ os: "other", crux: false });
  });
});
