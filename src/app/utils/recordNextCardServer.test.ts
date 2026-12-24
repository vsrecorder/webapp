import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MatchSummaryType } from "@app/types/match";
import { RecordGetByIdResponseType } from "@app/types/record";

vi.mock("@app/auth", () => ({ auth: vi.fn() }));

const fetchUpstream = vi.fn();
vi.mock("@app/utils/upstream", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/upstream")>()),
  fetchUpstream: (...args: unknown[]) => fetchUpstream(...args),
}));
const getHomeRecordsHead = vi.fn();
vi.mock("@app/utils/recordingNowServer", () => ({
  getHomeRecordsHead: (...args: unknown[]) => getHomeRecordsHead(...args),
}));
vi.mock("@app/utils/labArchetypeServer", () => ({
  getLabArchetypeCatalog: async () => [
    { id: "gardevoir-ex", name: "サーナイトex", sprites: ["0282"], variants: [] },
  ],
}));

const { getRecordNextCard } = await import("@app/utils/recordNextCardServer");

const record = {
  id: "r1",
  user_id: "u1",
  deck_id: "d1",
  deck_code_id: "c1",
  event_date: "2026-01-10T15:00:00.000Z",
  created_at: "2026-01-12T03:00:00.000Z",
} as unknown as RecordGetByIdResponseType;

const summary = { record_id: "r1", total: 2, wins: 0, losses: 2 } as unknown as MatchSummaryType;

const lost = (id: string, name: string, sprites: string[] = []) => ({
  id,
  created_at: "2026-01-12T03:00:00.000Z",
  victory_flg: false,
  draw_flg: false,
  default_victory_flg: false,
  default_defeat_flg: false,
  opponents_deck_info: name,
  memo: "",
  pokemon_sprites: sprites.map((sprite, i) => ({ id: sprite, position: i + 1 })),
});

const envRow = {
  fingerprint: "0282",
  count: 10,
  usage_rate: 0.123,
  wins: 0,
  losses: 0,
  win_rate: 0.5,
  pokemon_sprites: [],
};

// 上流の応答。URL の一部で引く。既定は「Myジム登録済み・2敗」で「次に向けて」が出る形
let upstream: Record<string, unknown>;

beforeEach(() => {
  upstream = {
    "/users/my_gyms": { user_gyms: [{ shop: { id: 1, name: "店" } }] },
    "/records/r1/matches": [lost("m1", "サーナイトex", ["0282"]), lost("m2", "名前だけ")],
    "/decks/d1": { id: "d1", name: "リザードンex", archived_at: "0001-01-01T00:00:00Z" },
    "/deckcodes/c1": { code: "abc-def" },
    "/deck_meta/weekly_usage": { decks: [envRow] },
    "/users/u1": { created_at: "2020-01-01T00:00:00Z" },
  };
  getHomeRecordsHead.mockResolvedValue([{}]);
  fetchUpstream.mockImplementation(async (url: string) => {
    const key = Object.keys(upstream).find((path) => url.includes(path));
    const body = key ? upstream[key] : new Error(`想定していない取得: ${url}`);
    if (body instanceof Error) throw body;
    return body;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  fetchUpstream.mockReset();
});

function run({
  cookies = {},
  ...overrides
}: {
  cookies?: Record<string, string>;
  record?: RecordGetByIdResponseType;
  summary?: MatchSummaryType;
} = {}) {
  return getRecordNextCard({
    userId: "u1",
    headers: {},
    record,
    summary,
    cookie: (name) => cookies[name],
    signal: new AbortController().signal,
    ...overrides,
  });
}

describe("getRecordNextCard", () => {
  it("Myジムが未登録なら「次はどこで対戦する？」。対戦一覧までは取らない", async () => {
    upstream["/users/my_gyms"] = { user_gyms: [] };

    expect(await run()).toEqual({ kind: "gym" });
    expect(fetchUpstream).toHaveBeenCalledTimes(1);
  });

  it("登録済みで勝ち越していなければ「次に向けて」。高さを決める中身も返す", async () => {
    expect(await run()).toMatchObject({
      kind: "step",
      view: {
        opponents: [
          { name: "名前だけ", env: null, labUrl: null },
          {
            name: "サーナイトex",
            env: { rank: "環境でいちばん多い", usage: "(使用率 12.3%)" },
            labUrl: "https://lab.vsrecorder.mobi/archetypes/gardevoir-ex",
          },
        ],
        deck: { name: "リザードンex", code: "abc-def" },
        nextTry: null,
        lastLostMatchId: "m2",
      },
    });
  });

  it("「次はどこで対戦する？」を閉じた記録では、「次に向けて」を置く", async () => {
    upstream["/users/my_gyms"] = { user_gyms: [] };

    const card = await run({ cookies: { nextGymPromptDismissed: "r1" } });
    expect(card?.kind).toBe("step");
  });

  it("「次に向けて」を閉じた記録・勝ち越した記録には置かない", async () => {
    expect(await run({ cookies: { nextStepDismissed: '["r0","r1"]' } })).toBeNull();
    expect(await run({ summary: { ...summary, wins: 2, losses: 1 } })).toBeNull();
    expect(await run({ summary: { ...summary, total: 1, losses: 1 } })).toBeNull();
  });

  it("対戦が0件・当日で記録中の記録では、何も取らずに抜ける", async () => {
    expect(await run({ summary: { ...summary, total: 0 } })).toBeNull();

    const today = { ...record, event_date: new Date().toISOString() };
    const now = new Date().toISOString();
    expect(await run({ record: today, summary: { ...summary, last_match_at: now } })).toBeNull();
    expect(fetchUpstream).not.toHaveBeenCalled();

    // 「記録を終える」を押したあとは出る
    const card = await run({
      record: today,
      summary: { ...summary, last_match_at: now },
      cookies: { recordingDismissed: "r1" },
    });
    expect(card?.kind).toBe("step");
  });

  it("始めたばかりでない人・使用デッキをアーカイブした記録には置かない", async () => {
    getHomeRecordsHead.mockResolvedValue([{}, {}, {}]);
    expect(await run()).toBeNull();

    getHomeRecordsHead.mockResolvedValue([{}]);
    upstream["/decks/d1"] = { id: "d1", name: "リザードンex", archived_at: "2026-01-01T00:00:00Z" };
    expect(await run()).toBeNull();
  });

  it("止めてある案内は置かない", async () => {
    upstream["/users/my_gyms"] = { user_gyms: [] };
    vi.stubEnv("NEXT_GYM_ENABLED", "false");
    expect((await run())?.kind).toBe("step");
    vi.stubEnv("NEXT_STEP_ENABLED", "false");
    expect(await run()).toBeNull();
  });

  it("順位だけ取れなくてもカードは置く。対戦一覧が取れなければ決めない", async () => {
    upstream["/deck_meta/weekly_usage"] = new Error("timeout");
    expect(await run()).toMatchObject({ kind: "step", view: { opponents: [{ env: null }, { env: null }] } });

    upstream["/records/r1/matches"] = new Error("timeout");
    await expect(run()).rejects.toThrow("timeout");
  });
});
