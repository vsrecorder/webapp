import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getPokemonSpriteNames, withSpriteNames } from "@app/utils/pokemonSpriteNamesServer";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  process.env.VSRECORDER_UPSTREAM_ORIGIN = "http://core.test";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
  delete process.env.VSRECORDER_UPSTREAM_ORIGIN;
});

describe("getPokemonSpriteNames", () => {
  it("スプライトの一覧を 1 日のキャッシュで引き、先頭の 0 を落とした ID → 名前にする", async () => {
    fetchMock.mockResolvedValue(
      Response.json([
        { id: "0887", name: "ドラパルト", image_url: "x" },
        { id: "0448_mega_z", name: "メガルカリオZ", image_url: "x" },
        { id: "", name: "名前だけ" },
        { id: "0001" },
        null,
      ]),
    );

    expect(await getPokemonSpriteNames()).toEqual({
      "887": "ドラパルト",
      "448_mega_z": "メガルカリオZ",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://core.test/api/v1beta/pokemon-sprites");
    expect(init.cache).toBe("force-cache");
    expect(init.next).toEqual({ revalidate: 86400 });
    // 応答が無くても、分類の取得を長く止めない
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("取れなかったとき・形が違うときは、例外にせず空の辞書を返す", async () => {
    fetchMock.mockResolvedValueOnce(new Response("error", { status: 500 }));
    expect(await getPokemonSpriteNames()).toEqual({});

    fetchMock.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect(await getPokemonSpriteNames()).toEqual({});

    fetchMock.mockResolvedValueOnce(Response.json({ error: "oops" }));
    expect(await getPokemonSpriteNames()).toEqual({});

    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 200 }));
    expect(await getPokemonSpriteNames()).toEqual({});
  });
});

describe("withSpriteNames", () => {
  const archetype = {
    deckCode: "a-1",
    archetypeName: "ドラパルトex",
    variantName: null,
    label: "ドラパルトex",
    sprites: ["0887", "0356"],
  };

  it("sprites と同じ並びで名前を書き込み、分からない枠は空文字にする", () => {
    const decks = withSpriteNames({ "a-1": archetype }, { "887": "ドラパルト" });

    expect(decks["a-1"]).toEqual({ ...archetype, spriteNames: ["ドラパルト", ""] });
  });

  it("名前が 1 つも分からない分類・未分類(スプライト無し)は、そのまま返す", () => {
    const unclassified = { ...archetype, deckCode: "b-2", label: null, archetypeName: null, sprites: [] };
    const decks = withSpriteNames({ "a-1": archetype, "b-2": unclassified }, { "25": "ピカチュウ" });

    expect(decks["a-1"]).toBe(archetype);
    expect(decks["b-2"]).toBe(unclassified);
  });
});
