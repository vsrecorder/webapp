import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UpstreamError } from "@app/utils/upstream";

const fetchUpstream = vi.fn();

vi.mock("@app/utils/upstream", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/upstream")>()),
  fetchUpstream: (url: string) => fetchUpstream(url),
}));
vi.mock("@app/utils/upstreamToken", () => ({ signUpstreamToken: () => "token" }));
vi.mock("@app/utils/weeklyDeckUsageUpstream", () => ({
  fetchWeeklyDeckUsage: async () => ({ decks: [] }),
}));

const { DECK_SKELETON_TIMEOUT_MS, getDeckDetailInitialData, getDeckSkeletonHint } =
  await import("@app/utils/deckDetailServer");

const DECK = { id: "d1", user_id: "u1", name: "デッキ", pokemon_sprites: [] };

// デッキ本体の応答だけを差し替える(戦績・きずなは空で返す)
function deckResponds(respond: () => unknown) {
  fetchUpstream.mockImplementation(async (url: string) => {
    if (url.includes("/decks/")) return respond();
    if (url.includes("/kizuna")) return { decks: [] };
    return { decks: [] };
  });
}

let consoleError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  fetchUpstream.mockReset();
  consoleError.mockRestore();
});

describe("getDeckDetailInitialData: 見せられないデッキ", () => {
  it("本人のデッキはそのまま返す", async () => {
    deckResponds(() => DECK);
    const data = await getDeckDetailInitialData("u1", "d1", false);

    expect(data.deckUnavailable).toBe(false);
    expect(data.deck?.id).toBe("d1");
  });

  it("他人のデッキ(公開デッキは上流から取れてしまう)は見せられないとする", async () => {
    deckResponds(() => ({ ...DECK, user_id: "someone-else" }));
    const data = await getDeckDetailInitialData("u1", "d1", false);

    expect(data.deckUnavailable).toBe(true);
    expect(data.deck).toBeNull();
  });

  it.each([400, 403, 404])(
    "上流の %i は見せられないとし、エラーのログは残さない",
    async (status) => {
      deckResponds(() => {
        throw new UpstreamError(status, { message: "x" });
      });
      const data = await getDeckDetailInitialData("u1", "d1", false);

      expect(data.deckUnavailable).toBe(true);
      expect(data.deck).toBeNull();
      expect(consoleError).not.toHaveBeenCalled();
    },
  );

  it("上流の障害(500)は見せられないとはせず、クライアントに取り直させる", async () => {
    deckResponds(() => {
      throw new UpstreamError(500, { message: "x" });
    });
    const data = await getDeckDetailInitialData("u1", "d1", false);

    expect(data.deckUnavailable).toBe(false);
    expect(data.deck).toBeNull();
    expect(consoleError).toHaveBeenCalled();
  });

  it("手前のプロキシが返した 404(JSON でない)は、見せられないとはしない", async () => {
    deckResponds(() => {
      throw new UpstreamError(404, { error: "upstream request failed" }, false);
    });
    const data = await getDeckDetailInitialData("u1", "d1", false);

    expect(data.deckUnavailable).toBe(false);
  });
});

describe("getDeckSkeletonHint: 骨格の手がかり", () => {
  it("取れたら、このデッキの形を返す", async () => {
    deckResponds(() => ({ ...DECK, created_at: "2026-12-01T00:00:00Z" }));

    expect(await getDeckSkeletonHint("u1", "d1", true)).toMatchObject({
      hasDeckCode: false,
      usage: null,
      kizunaLevel: null,
      envWinRate: null,
    });
  });

  it("他人のデッキの中身は渡さない", async () => {
    deckResponds(() => ({ ...DECK, user_id: "someone-else" }));

    expect(await getDeckSkeletonHint("u1", "d1", false)).toEqual({});
  });

  it("上限までに取れなければ、待たずに手がかり無しで返す", async () => {
    vi.useFakeTimers();
    try {
      deckResponds(() => new Promise(() => {}));
      const hint = getDeckSkeletonHint("u1", "d1", false);
      await vi.advanceTimersByTimeAsync(DECK_SKELETON_TIMEOUT_MS);

      expect(await hint).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("getDeckDetailInitialData: 全バージョンの一覧", () => {
  const codes = [{ id: "c2" }, { id: "c1" }];
  const respond = (deck: unknown, deckcodes: () => unknown) =>
    fetchUpstream.mockImplementation(async (url: string) => {
      if (url.endsWith("/deckcodes")) return deckcodes();
      if (url.includes("/decks/")) return deck;
      return { decks: [] };
    });

  it("デッキと一緒に取って渡す", async () => {
    respond(DECK, () => codes);
    expect((await getDeckDetailInitialData("u1", "d1", false)).deckcodes).toEqual(codes);
  });

  it("他人のデッキのバージョンは渡さない", async () => {
    respond({ ...DECK, user_id: "someone-else" }, () => codes);
    expect((await getDeckDetailInitialData("u1", "d1", false)).deckcodes).toBeNull();
  });

  it("一覧だけ取れなくても、デッキは出す", async () => {
    respond(DECK, () => {
      throw new UpstreamError(500, { message: "x" });
    });
    const data = await getDeckDetailInitialData("u1", "d1", false);

    expect(data.deckcodes).toBeNull();
    expect(data.deck?.id).toBe("d1");
    expect(consoleError).toHaveBeenCalled();
  });
});
