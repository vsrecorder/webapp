import { afterEach, describe, expect, it, vi } from "vitest";

import { NextRequest } from "next/server";

import { POST } from "@app/api/vitals/route";

/*
 * 実利用者の INP の受け口。中身の検査(sanitizeInpReport)は別でテストしているので、
 * ここでは「受けたものを 1 行でログに書く」「受けないものは書かない」を見る。
 */
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";

const report = {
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
  standalone: false,
};

function post(body: string, headers: Record<string, string> = {}) {
  return POST(
    new NextRequest("https://vsrecorder.mobi/api/vitals", {
      method: "POST",
      // sendBeacon が文字列を送るときの Content-Type
      headers: { "content-type": "text/plain;charset=UTF-8", "user-agent": ANDROID_CHROME, ...headers },
      body,
    }),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/vitals", () => {
  it("報告を 1 行でログに書き、204 を返す", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    const res = await post(JSON.stringify(report));

    expect(res.status).toBe(204);
    expect(log).toHaveBeenCalledTimes(1);
    const line = log.mock.calls[0][0] as string;
    expect(line.startsWith("web_vitals ")).toBe(true);
    expect(line).not.toMatch(/\n/);
    expect(JSON.parse(line.slice("web_vitals ".length))).toEqual({
      name: "INP",
      ...report,
      os: "android",
      crux: true,
    });
  });

  it("JSON でない本文・形の合わない本文は 400 で、ログに書かない", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    expect((await post("not json")).status).toBe(400);
    expect((await post("")).status).toBe(400);
    expect((await post(JSON.stringify({ ...report, value: "fast" }))).status).toBe(400);

    expect(log).not.toHaveBeenCalled();
  });

  it("大きすぎる本文は 413 で、ログに書かない", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    const res = await post(JSON.stringify({ ...report, target: "x".repeat(5000) }));

    expect(res.status).toBe(413);
    expect(log).not.toHaveBeenCalled();
  });
});
