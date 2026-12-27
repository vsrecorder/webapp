import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OfficialEventType } from "@app/types/official_event";
import { getAllCityleagueEventRefs, getOfficialEventsByTerm } from "@app/utils/cityleague";

// テストでは描画の外なので、React の cache を素通しにする(呼ぶたびに組み立てる)
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));

vi.mock("@app/utils/cityleague", () => ({
  getOfficialEventsByTerm: vi.fn(),
  getAllCityleagueEventRefs: vi.fn(),
}));

const { getPendingCityleagueEvents, getScheduledCityleagueEvents } = await import(
  "@app/utils/cityleagueUpcomingServer"
);

const event = (id: number, date: string) =>
  ({ id, date: `${date}T00:00:00+09:00` }) as unknown as OfficialEventType;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T12:00:00+09:00"), toFake: ["Date"] });
  vi.mocked(getOfficialEventsByTerm).mockResolvedValue([
    event(5, "2027-01-09"),
    event(4, "2027-01-09"),
    event(3, "2026-12-28"),
    event(2, "2026-12-27"),
    event(1, "2026-12-27"),
  ]);
  // 12/27 の 1 と、きょうの 3 は結果が載っている
  vi.mocked(getAllCityleagueEventRefs).mockResolvedValue([
    { id: 1, date: "2026-12-27T00:00:00+09:00", leagueType: 1 },
    { id: 3, date: "2026-12-28T00:00:00+09:00", leagueType: 1 },
  ]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("getPendingCityleagueEvents", () => {
  it("公式の予定から、結果が載っている大会を除く。開催日の早い順、同じ日は ID 順", async () => {
    expect((await getPendingCityleagueEvents()).map((pending) => pending.id)).toEqual([2, 4, 5]);
  });

  it("個別ページを出す期間(開催日の 7 日後まで)から、5 週間先までを引く", async () => {
    await getPendingCityleagueEvents();

    expect(getOfficialEventsByTerm).toHaveBeenCalledWith("2026-12-21", "2027-02-01");
  });
});

describe("getScheduledCityleagueEvents", () => {
  it("きょう以降の大会だけにする(開催予定の一覧に、終わった大会を並べない)", async () => {
    expect((await getScheduledCityleagueEvents()).map((scheduled) => scheduled.id)).toEqual([
      4, 5,
    ]);
  });
});
