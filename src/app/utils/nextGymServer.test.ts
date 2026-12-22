import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/*
 * 「始めた人の2週目」の案(SECOND_WEEK_PLAN.md)をホームに出すかの判定と、案Aの中身。
 * 上流への呼び出しは URL ごとに応答を決めて差し替える。
 */
// upstreamToken が読み込む認証(next-auth)は、ここでは使わない
vi.mock("@app/auth", () => ({ auth: vi.fn() }));

const fetchCoreApi = vi.fn();
vi.mock("@app/utils/coreApiFetch", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/coreApiFetch")>()),
  fetchCoreApi: (...args: unknown[]) => fetchCoreApi(...args),
}));

beforeAll(() => {
  vi.stubEnv("VSRECORDER_JWT_SECRET", "test-secret");
  vi.stubEnv("VSRECORDER_DOMAIN", "upstream.test");
});

const { decideHomeNextGym, getNextGymPrompt } = await import("@app/utils/nextGymServer");

// 2026-12-22(火) 15:00 JST
const NOW = new Date("2026-12-22T15:00:00+09:00").getTime();

function jstDate(ymd: string): string {
  return new Date(`${ymd}T00:00:00+09:00`).toISOString();
}

function jstTime(ymd: string, hhmm: string): string {
  return new Date(`${ymd}T${hhmm}:00+09:00`).toISOString();
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function record(id: string, eventDate: string, officialEventId = 0) {
  return {
    cursor: id,
    data: {
      id,
      event_date: jstDate(eventDate),
      official_event_id: officialEventId,
      tonamel_event_id: "",
      unofficial_event_id: "",
    },
  };
}

function officialEvent(id: number, ymd: string, hhmm: string, overrides: object = {}) {
  return {
    id,
    title: "【26/12】ポケモンカードジム　ジムバトル",
    date: jstDate(ymd),
    started_at: jstTime(ymd, hhmm),
    ended_at: jstTime(ymd, "17:00"),
    type_id: 4,
    shop_id: 10317,
    shop_name: "カードショップA",
    ...overrides,
  };
}

type Routes = Record<string, () => Response>;

// URL のパス(クエリを除く)で応答を選ぶ。知らない URL は 404
function route(routes: Routes) {
  fetchCoreApi.mockImplementation(async (url: string) => {
    const path = new URL(url).pathname;
    const handler = routes[path];
    return handler ? handler() : json({ error: "not found" }, 404);
  });
}

const myGymsEmpty = { start_date: "", end_date: "", limit: 5, user_gyms: [], count: 0, official_events: [] };

const baseArgs = {
  userId: "user-1",
  totalRecords: 1,
  daysSinceSignup: 3,
  recordingNow: false,
  winback: false,
  myGymEvents: myGymsEmpty,
  dismissed: undefined,
  now: NOW,
};

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("decideHomeNextGym", () => {
  it("記録0件・記録中・おかえりカードのときは出さない(上流にも聞かない)", async () => {
    expect(await decideHomeNextGym({ ...baseArgs, totalRecords: 0 })).toBeNull();
    expect(await decideHomeNextGym({ ...baseArgs, recordingNow: true })).toBeNull();
    expect(await decideHomeNextGym({ ...baseArgs, winback: true })).toBeNull();
    expect(fetchCoreApi).not.toHaveBeenCalled();
  });

  it("記録3件以上で登録から29日を過ぎていれば出さない", async () => {
    expect(
      await decideHomeNextGym({ ...baseArgs, totalRecords: 3, daysSinceSignup: 29 }),
    ).toBeNull();
  });

  it("Myジムが取れなかったときは判定できないので出さない", async () => {
    expect(await decideHomeNextGym({ ...baseArgs, myGymEvents: undefined })).toBeNull();
  });

  it("Myジムが未登録なら、最新の記録のお店と次の予定で案Aを出す", async () => {
    route({
      "/api/v1beta/records": () => json({ records: [record("rec-1", "2026-12-20", 606466)] }),
      "/api/v1beta/official_events/606466": () => json(officialEvent(606466, "2026-12-20", "13:00")),
      "/api/v1beta/shops/10317/official_events": () =>
        json({
          shop: { id: 10317, name: "カードショップA 町田店" },
          official_events: [officialEvent(606466, "2026-12-20", "13:00"), officialEvent(606500, "2026-12-26", "14:00")],
        }),
    });

    const ret = await decideHomeNextGym(baseArgs);

    expect(ret?.kind).toBe("prompt");
    if (ret?.kind !== "prompt") return;
    expect(ret.prompt.recordId).toBe("rec-1");
    expect(ret.prompt.shop).toEqual({ id: 10317, name: "カードショップA 町田店" });
    expect(ret.prompt.nextEvent?.id).toBe(606500);
  });

  it("未来日の記録(予定を先に作った)は飛ばして、今日以前の最新の記録を受ける", async () => {
    route({
      "/api/v1beta/records": () =>
        json({ records: [record("rec-future", "2026-12-27"), record("rec-past", "2026-12-20")] }),
    });

    const ret = await decideHomeNextGym(baseArgs);

    expect(ret?.kind === "prompt" && ret.prompt.recordId).toBe("rec-past");
    // 自由形式(公式イベントなし)なのでお店は分からない
    expect(ret?.kind === "prompt" && ret.prompt.shop).toBeNull();
  });

  it("最新の記録で × を押していれば出さない", async () => {
    route({ "/api/v1beta/records": () => json({ records: [record("rec-1", "2026-12-20")] }) });

    expect(await decideHomeNextGym({ ...baseArgs, dismissed: "rec-1" })).toBeNull();
  });

  it("Myジムを登録していれば案B。今日の予定は始まっていても「今日の対戦」にする", async () => {
    route({ "/api/v1beta/records": () => json({ records: [record("rec-1", "2026-12-20", 1)] }) });

    const ret = await decideHomeNextGym({
      ...baseArgs,
      myGymEvents: {
        ...myGymsEmpty,
        user_gyms: [{ shop: { id: 10317, name: "カードショップA" }, created_at: "" }],
        official_events: [officialEvent(2, "2026-12-22", "13:00"), officialEvent(3, "2026-12-26", "14:00")],
      } as never,
    });

    expect(ret).toMatchObject({ kind: "battle", isToday: true, event: { id: 2 } });
  });

  it("案Bでは、今日すでに記録した人に同じ日の予定を挙げず、翌日以降を出す", async () => {
    route({ "/api/v1beta/records": () => json({ records: [record("rec-1", "2026-12-22", 9)] }) });

    const ret = await decideHomeNextGym({
      ...baseArgs,
      myGymEvents: {
        ...myGymsEmpty,
        user_gyms: [{ shop: { id: 10317, name: "カードショップA" }, created_at: "" }],
        official_events: [officialEvent(2, "2026-12-22", "18:00"), officialEvent(3, "2026-12-26", "14:00")],
      } as never,
    });

    expect(ret).toMatchObject({ kind: "battle", isToday: false, event: { id: 3 } });
  });

  it("案Bでは、記録済みのイベントを「次」に挙げない", async () => {
    route({ "/api/v1beta/records": () => json({ records: [record("rec-1", "2026-12-20", 2)] }) });

    const ret = await decideHomeNextGym({
      ...baseArgs,
      myGymEvents: {
        ...myGymsEmpty,
        user_gyms: [{ shop: { id: 10317, name: "カードショップA" }, created_at: "" }],
        official_events: [officialEvent(2, "2026-12-22", "13:00"), officialEvent(3, "2026-12-26", "14:00")],
      } as never,
    });

    expect(ret).toMatchObject({ kind: "battle", isToday: false, event: { id: 3 } });
  });

  it("案Bで予定が無ければ、予定なしの形で出す", async () => {
    route({ "/api/v1beta/records": () => json({ records: [record("rec-1", "2026-12-20")] }) });

    const ret = await decideHomeNextGym({
      ...baseArgs,
      myGymEvents: {
        ...myGymsEmpty,
        user_gyms: [{ shop: { id: 10317, name: "カードショップA" }, created_at: "" }],
      } as never,
    });

    expect(ret).toEqual({ kind: "battle", event: null, isToday: false });
  });
});

describe("getNextGymPrompt", () => {
  it("大型大会はお店が分からない形で返す(店舗の予定は引かない)", async () => {
    route({
      "/api/v1beta/official_events/1": () => json(officialEvent(1, "2026-12-20", "10:00", { type_id: 1 })),
    });

    const ret = await getNextGymPrompt({ id: "rec-1", official_event_id: 1 }, NOW);

    expect(ret).toEqual({ recordId: "rec-1", shop: null, nextEvent: null });
    expect(fetchCoreApi).toHaveBeenCalledTimes(1);
  });

  it("店舗の予定が取れなくても、お店の名前はイベントから出す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    route({
      "/api/v1beta/official_events/606466": () => json(officialEvent(606466, "2026-12-20", "13:00")),
      "/api/v1beta/shops/10317/official_events": () => json({ error: "boom" }, 500),
    });

    const ret = await getNextGymPrompt({ id: "rec-1", official_event_id: 606466 }, NOW);

    expect(ret).toEqual({
      recordId: "rec-1",
      shop: { id: 10317, name: "カードショップA" },
      nextEvent: null,
    });
  });

  it("今日の記録を受けた案内では、今日の残りの回を挙げず別の日を出す", async () => {
    route({
      "/api/v1beta/official_events/606466": () => json(officialEvent(606466, "2026-12-22", "13:00")),
      "/api/v1beta/shops/10317/official_events": () =>
        json({
          shop: { id: 10317, name: "カードショップA" },
          official_events: [officialEvent(606467, "2026-12-22", "18:00"), officialEvent(606500, "2026-12-23", "13:00")],
        }),
    });

    const ret = await getNextGymPrompt({ id: "rec-1", official_event_id: 606466 }, NOW);

    expect(ret.nextEvent?.id).toBe(606500);
  });

  it("後日入力した記録では、今日これから始まる回を「次」に挙げ、もう始まった回は挙げない", async () => {
    route({
      "/api/v1beta/official_events/606466": () => json(officialEvent(606466, "2026-12-20", "10:00")),
      "/api/v1beta/shops/10317/official_events": () =>
        json({
          shop: { id: 10317, name: "カードショップA" },
          official_events: [
            officialEvent(606466, "2026-12-20", "10:00"),
            officialEvent(606467, "2026-12-22", "13:00"),
            officialEvent(606468, "2026-12-22", "18:00"),
            officialEvent(606500, "2026-12-29", "14:00"),
          ],
        }),
    });

    const ret = await getNextGymPrompt({ id: "rec-1", official_event_id: 606466 }, NOW);

    expect(ret.nextEvent?.id).toBe(606468);
  });
});
