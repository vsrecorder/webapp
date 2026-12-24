import { describe, expect, it, vi } from "vitest";

import { isDocumentRequest } from "@app/utils/documentRequest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));

const ask = (headers: Record<string, string>) => {
  request.headers = new Headers(headers);
  return isDocumentRequest();
};

describe("isDocumentRequest", () => {
  it("Sec-Fetch-Dest があれば、それで決める", async () => {
    expect(await ask({ "sec-fetch-dest": "document" })).toBe(true);
    // 画面の中の移動と先読み。Accept に text/html があっても、ページごと開くのではない
    expect(await ask({ "sec-fetch-dest": "empty", accept: "text/html" })).toBe(false);
    expect(await ask({ "sec-fetch-dest": "iframe", accept: "text/html" })).toBe(false);
  });

  // iOS Safari 16.4 より前などは Sec-Fetch-Dest を送らない
  it("Sec-Fetch-Dest が無ければ、Accept に text/html があるかで決める", async () => {
    expect(
      await ask({ accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" }),
    ).toBe(true);
    // Next の画面の中の移動と先読みは Accept を付けない(ブラウザの既定の */* になる)
    expect(await ask({ accept: "*/*" })).toBe(false);
    expect(await ask({})).toBe(false);
  });
});
