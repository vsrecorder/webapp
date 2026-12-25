import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchUpstream = vi.fn();
vi.mock("@app/utils/upstream", () => ({
  fetchUpstream: (url: string) => fetchUpstream(url),
  upstreamUrl: (strings: TemplateStringsArray, ...values: unknown[]) =>
    String.raw({ raw: strings }, ...values),
}));
vi.mock("@app/utils/upstreamToken", () => ({ signUpstreamToken: () => "token" }));

import { EMPTY_DECK_LIST_FILTER } from "@app/utils/deckListFilter";
import { deckListUpstreamUrl, getDecksInitialData } from "@app/utils/deckListServer";

const page = (n: number) => ({ decks: Array.from({ length: n }, () => ({ cursor: "", data: {} })) });

// 利用中・アーカイブ済みの件数を決めて、上流の応答を作る
function upstream(inuse: number, archived: number | Error) {
  fetchUpstream.mockImplementation(async (url: string) => {
    if (!url.includes("/decks?")) return {};
    if (!url.includes("archived=true")) return page(inuse);
    if (archived instanceof Error) throw archived;
    return page(archived);
  });
}

const archivedChecks = () =>
  fetchUpstream.mock.calls.filter(([url]) => url.includes("limit=1&archived=true")).length;

beforeEach(() => {
  fetchUpstream.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getDecksInitialData の hasArchived", () => {
  it("利用中が0件のときだけ、アーカイブ済みの有無を確かめる", async () => {
    upstream(0, 1);
    expect((await getDecksInitialData("u1", false)).hasArchived).toBe(true);
    upstream(0, 0);
    expect((await getDecksInitialData("u2", false)).hasArchived).toBe(false);
    expect(archivedChecks()).toBe(2);
  });

  it("利用中があるとき・アーカイブ済みのタブでは問い合わせを増やさない", async () => {
    upstream(2, 0);
    expect((await getDecksInitialData("u3", false)).hasArchived).toBeNull();
    expect((await getDecksInitialData("u4", true)).hasArchived).toBeNull();
    expect(archivedChecks()).toBe(0);
  });

  it("確かめられなければ null にして、ページは出す", async () => {
    upstream(0, new Error("503"));
    const data = await getDecksInitialData("u5", false);
    expect(data.hasArchived).toBeNull();
    expect(data.decks?.decks).toEqual([]);
  });
});

describe("deckListUpstreamUrl", () => {
  it("条件が無ければ、これまでと同じ URL(1件多く取る)", () => {
    expect(deckListUpstreamUrl({ archived: false })).toBe("/api/v1beta/decks?limit=31&archived=false&cursor=");
    expect(deckListUpstreamUrl({ archived: true, cursor: "c1", filter: EMPTY_DECK_LIST_FILTER })).toBe(
      "/api/v1beta/decks?limit=31&archived=true&cursor=c1",
    );
  });

  it("条件は上流のキーに直して付ける", () => {
    const url = deckListUpstreamUrl({
      archived: false,
      filter: {
        ...EMPTY_DECK_LIST_FILTER,
        usage: "unused",
        month: "2026-11",
        tag: "01KTAG00000000000000000001",
        q: "ボム",
      },
    });
    const params = new URL(url, "http://upstream").searchParams;

    expect(Object.fromEntries(params)).toEqual({
      limit: "31",
      archived: "false",
      cursor: "",
      usage_status: "unused",
      from_date: "2026-11-01",
      to_date: "2026-11-30",
      tag_id: "01KTAG00000000000000000001",
      keyword: "ボム",
    });
  });
});

describe("getDecksInitialData の絞り込み", () => {
  const deckUrls = () =>
    fetchUpstream.mock.calls.map(([url]) => url as string).filter((url) => url.includes("/decks?"));

  it("1ページ目を、URL の条件で取る", async () => {
    upstream(2, 0);
    await getDecksInitialData("u6", false, "usage=used&year=2026");

    expect(deckUrls()).toHaveLength(1);
    expect(deckUrls()[0]).toContain("&from_date=2026-01-01&to_date=2026-12-31&usage_status=used");
  });

  it("絞り込んで0件でも、アーカイブ済みの有無は確かめない(利用中が無いとは限らない)", async () => {
    upstream(0, 3);
    const data = await getDecksInitialData("u7", false, "usage=unused");

    expect(data.hasArchived).toBeNull();
    expect(data.decks?.decks).toEqual([]);
    expect(archivedChecks()).toBe(0);
  });

  it("形の合わない条件は捨てて、条件なしとして取る", async () => {
    upstream(0, 1);
    const data = await getDecksInitialData("u8", false, "usage=sometimes&month=2026-13");

    expect(deckUrls()[0]).toBe("/api/v1beta/decks?limit=31&archived=false&cursor=");
    expect(data.hasArchived).toBe(true);
  });
});
