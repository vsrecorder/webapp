import { describe, expect, it } from "vitest";

import { readJsonBody } from "@app/utils/requestBody";
import { BadRequestError, upstreamErrorResponse } from "@app/utils/upstream";

function requestWith(body: string): Request {
  return new Request("https://example.test/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

describe("readJsonBody", () => {
  it("JSON のオブジェクトと配列を返す", async () => {
    await expect(readJsonBody(requestWith('{"name":"x"}'))).resolves.toEqual({ name: "x" });
    await expect(readJsonBody(requestWith("[1,2]"))).resolves.toEqual([1, 2]);
  });

  it("壊れた JSON は BadRequestError にする", async () => {
    await expect(readJsonBody(requestWith("{oops"))).rejects.toBeInstanceOf(BadRequestError);
    await expect(readJsonBody(requestWith(""))).rejects.toBeInstanceOf(BadRequestError);
  });

  it("オブジェクト以外の JSON は BadRequestError にする", async () => {
    await expect(readJsonBody(requestWith("null"))).rejects.toBeInstanceOf(BadRequestError);
    await expect(readJsonBody(requestWith("123"))).rejects.toBeInstanceOf(BadRequestError);
    await expect(readJsonBody(requestWith('"text"'))).rejects.toBeInstanceOf(BadRequestError);
  });

  it("Content-Type が application/json でない要求は、本文が JSON として読めても BadRequestError にする", async () => {
    const withType = (contentType: string | null) =>
      new Request("https://example.test/api", {
        method: "POST",
        headers: contentType === null ? {} : { "Content-Type": contentType },
        // 本文なしだと Content-Type が付かないので、型の無い本文(バイト列)で送る
        body: new TextEncoder().encode('{"name":"x"}'),
      });

    // フォームが送れる 3 種類と、指定なし
    for (const contentType of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x", null]) {
      const error = await readJsonBody(withType(contentType)).catch((e) => e);

      expect(error, String(contentType)).toBeInstanceOf(BadRequestError);
      expect(upstreamErrorResponse(error).status).toBe(400);
    }

    // application/json で始まるだけの別の種類
    await expect(readJsonBody(withType("application/jsonx"))).rejects.toBeInstanceOf(BadRequestError);
    await expect(readJsonBody(withType("text/plain; a=application/json"))).rejects.toBeInstanceOf(BadRequestError);
  });

  it("charset 付き・大文字の application/json は通す", async () => {
    for (const contentType of ["application/json; charset=utf-8", "application/json;charset=UTF-8", "Application/JSON"]) {
      const request = new Request("https://example.test/api", {
        method: "POST",
        headers: { "Content-Type": contentType },
        body: '{"name":"x"}',
      });

      await expect(readJsonBody(request), contentType).resolves.toEqual({ name: "x" });
    }
  });

  it("upstreamErrorResponse が 400 に変換する", async () => {
    const error = await readJsonBody(requestWith("{oops")).catch((e) => e);
    const response = upstreamErrorResponse(error);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "request body is not valid JSON" });
  });
});
