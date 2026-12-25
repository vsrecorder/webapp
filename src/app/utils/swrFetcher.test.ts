import { afterEach, describe, expect, it, vi } from "vitest";

import { SwrFetchError, swrFetcher } from "@app/utils/swrFetcher";

describe("swrFetcher", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("200 なら JSON を返す", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })),
    );

    await expect(swrFetcher<{ ok: boolean }>("/api/x")).resolves.toEqual({ ok: true });
  });

  it("204(本文なし)は null を返す", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 204 })),
    );

    await expect(swrFetcher<unknown>("/api/x")).resolves.toBeNull();
  });

  it("失敗はステータス付きの SwrFetchError にする", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 429 })),
    );

    const error = await swrFetcher("/api/x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SwrFetchError);
    expect((error as SwrFetchError).status).toBe(429);
  });
});
