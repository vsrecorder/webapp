import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getDeckArchetypesByCodes,
  getDeckArchetypesByEvent,
  lookupDeckArchetypesByCodes,
} from "@app/utils/deckArchetypeServer";

/*
 * スプライトのポケモン名の取得は差し替える(別の fetch なので、vslab への照会の回数を数えられなくなる)。
 * 書き込む処理(withSpriteNames)は本物を使う
 */
const spriteNamesMock = vi.hoisted(() => vi.fn(async (): Promise<Record<string, string>> => ({})));

vi.mock("@app/utils/pokemonSpriteNamesServer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/pokemonSpriteNamesServer")>()),
  getPokemonSpriteNames: spriteNamesMock,
}));

const entry = (deckCode: string) => ({
  deckCode,
  archetypeName: "ドラパルトex",
  variantName: null,
  label: "ドラパルトex",
  sprites: ["0887"],
});

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  delete process.env.VSLAB_ORIGIN;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

describe("getDeckArchetypesByEvent", () => {
  it("vslab の大会指定の口を引き、デッキコード → 種類の辞書にする", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ rulesVersion: "v1", decks: { "a-1": entry("a-1") }, notFound: [] }),
    );

    const map = await getDeckArchetypesByEvent(1115603);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://lab.vsrecorder.mobi/api/archetypes/classify?event=1115603",
    );
    expect(map["a-1"].label).toBe("ドラパルトex");
    // 名前が引けなければ、項目を足さない
    expect(map["a-1"]).not.toHaveProperty("spriteNames");
  });

  it("スプライトのポケモン名が引ければ、分類に書き込む(画像の alt に使う)", async () => {
    spriteNamesMock.mockResolvedValueOnce({ "887": "ドラパルト" });
    fetchMock.mockResolvedValue(
      Response.json({
        decks: { "a-1": { ...entry("a-1"), sprites: ["0887", "0356"] } },
        notFound: [],
      }),
    );

    const map = await getDeckArchetypesByEvent(1115604);

    // 並びは sprites と同じ。名前の分からない枠は空文字
    expect(map["a-1"].spriteNames).toEqual(["ドラパルト", ""]);
  });

  it("vslab の索引の遅れで欠けた応答が長く残らないよう、Data Cache には 1 分だけ置く", async () => {
    fetchMock.mockResolvedValue(new Response("not found", { status: 404 }));

    await getDeckArchetypesByEvent(1115603);
    await getDeckArchetypesByCodes(["a-1"]);
    await getDeckArchetypesByCodes(["a-1"], { environmentId: "m6a", date: "2026-09-22" });

    for (const [, init] of fetchMock.mock.calls) {
      expect(init.cache).toBe("force-cache");
      expect(init.next).toEqual({ revalidate: 60 });
    }
  });

  it("VSLAB_ORIGIN で向き先を変えられる", async () => {
    process.env.VSLAB_ORIGIN = "http://localhost:6757";
    fetchMock.mockResolvedValue(Response.json({ decks: {} }));

    await getDeckArchetypesByEvent(1);

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:6757/api/archetypes/classify?event=1",
    );
  });

  it("索引に無い大会(404)は静かに空、それ以外の失敗は警告して空", async () => {
    fetchMock.mockResolvedValueOnce(new Response("not found", { status: 404 }));
    expect(await getDeckArchetypesByEvent(1)).toEqual({});
    expect(console.warn).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(new Response("error", { status: 500 }));
    expect(await getDeckArchetypesByEvent(1)).toEqual({});
    expect(console.warn).toHaveBeenCalledTimes(1);

    fetchMock.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect(await getDeckArchetypesByEvent(1)).toEqual({});
    expect(console.warn).toHaveBeenCalledTimes(2);
  });

  it("大会 ID でないものは引かない", async () => {
    expect(await getDeckArchetypesByEvent(0)).toEqual({});
    expect(await getDeckArchetypesByEvent(Number.NaN)).toEqual({});
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("getDeckArchetypesByCodes", () => {
  it("100 件ごとに分けて引き、1 つの辞書にまとめる", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const codes = decodeURIComponent(new URL(url).searchParams.get("codes") ?? "").split(",");
      return Response.json({
        decks: Object.fromEntries(codes.map((code) => [code, entry(code)])),
        notFound: [],
      });
    });

    const codes = Array.from({ length: 150 }, (_, i) => `code-${String(i).padStart(3, "0")}`);
    const map = await getDeckArchetypesByCodes([...codes, ...codes]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(Object.keys(map)).toHaveLength(150);
    expect(map["code-149"].deckCode).toBe("code-149");
  });

  it("大会の環境と日付を添えると、vslab に渡す(索引に無いデッキも判定させる)", async () => {
    fetchMock.mockResolvedValue(Response.json({ decks: { "a-1": entry("a-1") } }));

    await getDeckArchetypesByCodes(["a-1"], { environmentId: "m6a", date: "2026-09-22" });

    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://lab.vsrecorder.mobi/api/archetypes/classify?codes=a-1&environment=m6a&date=2026-09-22",
    );
  });

  it("環境付きの照会は 20 件ごとに分ける(vslab 側の上限が索引のデッキより小さい)", async () => {
    fetchMock.mockResolvedValue(Response.json({ decks: {} }));

    const codes = Array.from({ length: 21 }, (_, i) => `code-${String(i).padStart(3, "0")}`);
    await getDeckArchetypesByCodes(codes, { environmentId: "m6a", date: "2026-09-22" });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(decodeURIComponent(String(fetchMock.mock.calls[0][0])).split("codes=")[1].split("&")[0].split(",")).toHaveLength(20);
  });

  it("形の合わないコードは送らず、空なら引かない", async () => {
    fetchMock.mockResolvedValue(Response.json({ decks: {} }));

    expect(await getDeckArchetypesByCodes(["", "bad code"])).toEqual({});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("一部の塊が失敗しても残りは返す", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ decks: { "a-1": entry("a-1") } }))
      .mockResolvedValueOnce(new Response("error", { status: 502 }));

    const codes = Array.from({ length: 101 }, (_, i) => `code-${String(i).padStart(3, "0")}`);
    const map = await getDeckArchetypesByCodes(codes);

    expect(map).toEqual({ "a-1": entry("a-1") });
  });
});

describe("lookupDeckArchetypesByCodes", () => {
  it("応答の辞書に無いコードを、まだ分類できないもの(pending)として返す", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ decks: { "a-1": entry("a-1") }, notFound: ["b-1"] }),
    );

    expect(await lookupDeckArchetypesByCodes(["b-1", "a-1"])).toEqual({
      decks: { "a-1": entry("a-1") },
      pending: ["b-1"],
    });
  });

  // vslab の障害で大会結果がまるごと隠れないよう、応答の無い塊は「待ち」に数えない
  it("失敗した塊・形の違う応答のコードは pending に入れない", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ decks: {} }))
      .mockResolvedValueOnce(new Response("error", { status: 502 }));

    const codes = Array.from({ length: 101 }, (_, i) => `code-${String(i).padStart(3, "0")}`);
    const lookup = await lookupDeckArchetypesByCodes(codes);

    expect(lookup.pending).toHaveLength(100);
    expect(lookup.pending).not.toContain("code-100");

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(Response.json({ error: "oops" }));
    expect(await lookupDeckArchetypesByCodes(["a-1"])).toEqual({ decks: {}, pending: [] });
  });

  // 分類待ちの判定は 1 枚のスナップショットで持つ。URL ごとに切れる Data Cache を通すと画面ごとに食い違う
  it("fresh なら Data Cache を通さず今の答えを聞く", async () => {
    fetchMock.mockResolvedValue(Response.json({ decks: {} }));

    await lookupDeckArchetypesByCodes(["a-1"], { fresh: true });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.cache).toBe("no-store");
    expect(init).not.toHaveProperty("next");
  });
});
