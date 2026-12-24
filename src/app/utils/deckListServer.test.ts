import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchUpstream = vi.fn();
vi.mock("@app/utils/upstream", () => ({
  fetchUpstream: (url: string) => fetchUpstream(url),
  upstreamUrl: (strings: TemplateStringsArray, ...values: unknown[]) =>
    String.raw({ raw: strings }, ...values),
}));
vi.mock("@app/utils/upstreamToken", () => ({ signUpstreamToken: () => "token" }));

import { getDecksInitialData } from "@app/utils/deckListServer";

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
