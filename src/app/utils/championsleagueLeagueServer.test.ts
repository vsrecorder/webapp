import { beforeEach, describe, expect, it, vi } from "vitest";

import { ChampionsleagueScheduleType } from "@app/types/championsleague_schedule";
import { OfficialEventType } from "@app/types/official_event";
import {
  getChampionsleagueResultsByScheduleId,
  getChampionsleagueScheduleById,
  getOfficialEventsByIds,
} from "@app/utils/championsleague";
import { getChampionsleagueDeckArchetypes } from "@app/utils/championsleagueArchetypeServer";
import {
  getChampionsleagueLeagueView,
  getChampionsleagueLeagueViews,
} from "@app/utils/championsleagueLeagueServer";
import { getDeckSummaries } from "@app/utils/deckSummaryServer";

vi.mock("@app/utils/championsleague", async (original) => ({
  ...(await original<typeof import("@app/utils/championsleague")>()),
  getChampionsleagueScheduleById: vi.fn(),
  getChampionsleagueResultsByScheduleId: vi.fn(),
  getOfficialEventsByIds: vi.fn(),
}));
vi.mock("@app/utils/championsleagueArchetypeServer", () => ({
  getChampionsleagueDeckArchetypes: vi.fn(async () => ({})),
}));
vi.mock("@app/utils/deckSummaryServer", () => ({ getDeckSummaries: vi.fn(async () => ({})) }));

const schedule = {
  id: "cl2025_tokyo",
  title: "チャンピオンズリーグ2025 東京",
  from_date: "2025-03-08T00:00:00+09:00",
  to_date: "2025-03-09T00:00:00+09:00",
} as unknown as ChampionsleagueScheduleType;

const eventResult = (id: number, leagueType: number, day: string, players: string[]) => ({
  championsleague_schedule_id: "cl2025_tokyo",
  official_event_id: id,
  league_type: leagueType,
  date: new Date(`${day}T00:00:00+09:00`),
  event_detail_result_url: "",
  results: players.map((player_name, index) => ({
    player_id: "",
    player_name,
    rank: index + 1,
    deck_code: `code-${id}-${index + 1}`,
  })),
});

const response = (...eventResults: ReturnType<typeof eventResult>[]) => ({
  championsleague_schedule_id: "cl2025_tokyo",
  count: eventResults.length,
  event_results: eventResults,
});

// 波かっこを外すとモックが戻り値になり、vitest が後片付けの関数として呼んでしまう
beforeEach(() => {
  vi.mocked(getChampionsleagueScheduleById).mockReset();
  vi.mocked(getChampionsleagueResultsByScheduleId).mockReset();
  vi.mocked(getOfficialEventsByIds).mockReset();
  vi.mocked(getOfficialEventsByIds).mockResolvedValue({
    1: { title: "", venue: "幕張メッセ" } as unknown as OfficialEventType,
  });
  vi.mocked(getDeckSummaries).mockClear();
  vi.mocked(getChampionsleagueDeckArchetypes).mockClear();
});

describe("getChampionsleagueLeagueView", () => {
  it("区分で絞った結果を開催順に並べ、カード内訳は要約文に載る優勝のぶんだけ引く", async () => {
    vi.mocked(getChampionsleagueScheduleById).mockResolvedValue(schedule);
    vi.mocked(getChampionsleagueResultsByScheduleId).mockResolvedValue(
      response(
        eventResult(2, 4, "2025-03-09", ["二日目の優勝", "二日目の準優勝"]),
        eventResult(1, 4, "2025-03-08", ["一日目の優勝"]),
      ),
    );

    const view = await getChampionsleagueLeagueView("cl2025_tokyo", "master");

    expect(getChampionsleagueResultsByScheduleId).toHaveBeenCalledWith("cl2025_tokyo", 4);
    expect(view?.leagueName).toBe("マスターリーグ");
    expect(view?.venue).toBe("幕張メッセ");
    expect(view?.events.map((event) => event.officialEventId)).toEqual([1, 2]);
    expect(view?.events.map((event) => event.ranks)).toEqual([[1], [1, 2]]);
    expect(view?.summary).toContain("二日目の優勝選手");
    // 入賞の全員ぶんは引かない(ページ本体より早く揃える)
    const codes = vi.mocked(getDeckSummaries).mock.calls[0][0];
    expect(codes).toContain("code-2-1");
    expect(codes).not.toContain("code-2-2");
  });

  it("知らない区分・無い大会・結果の無い区分では何も返さない", async () => {
    expect(await getChampionsleagueLeagueView("cl2025_tokyo", "unknown")).toBeUndefined();
    expect(getChampionsleagueScheduleById).not.toHaveBeenCalled();

    vi.mocked(getChampionsleagueScheduleById).mockResolvedValue(null);
    vi.mocked(getChampionsleagueResultsByScheduleId).mockResolvedValue(response());
    expect(await getChampionsleagueLeagueView("none", "master")).toBeUndefined();

    vi.mocked(getChampionsleagueScheduleById).mockResolvedValue(schedule);
    vi.mocked(getChampionsleagueResultsByScheduleId).mockResolvedValue(null);
    expect(await getChampionsleagueLeagueView("cl2025_tokyo", "master")).toBeUndefined();
  });
});

describe("getChampionsleagueLeagueViews", () => {
  it("大会のすべての区分を、区分ページのパスをキーにして返す", async () => {
    vi.mocked(getChampionsleagueResultsByScheduleId).mockResolvedValue(
      response(
        eventResult(1, 4, "2025-03-08", ["マスターの優勝"]),
        eventResult(3, 3, "2025-03-08", ["シニアの優勝", "シニアの準優勝"]),
      ),
    );

    const views = await getChampionsleagueLeagueViews(schedule);

    // 区分で絞らずに1回で引く(大会ページ本体と同じ照会)
    expect(getChampionsleagueResultsByScheduleId).toHaveBeenCalledExactlyOnceWith("cl2025_tokyo");
    expect(Object.keys(views).sort()).toEqual([
      "/cityleague_results/championsleagues/cl2025_tokyo/master",
      "/cityleague_results/championsleagues/cl2025_tokyo/senior",
    ]);
    expect(views["/cityleague_results/championsleagues/cl2025_tokyo/senior"].resultCount).toBe(2);
    expect(views["/cityleague_results/championsleagues/cl2025_tokyo/master"].summary).toContain(
      "マスターの優勝選手",
    );
    // デッキの種類は優勝のぶんだけ(大会ページ本体と同じ照会)
    expect(vi.mocked(getChampionsleagueDeckArchetypes).mock.calls[0][3]).toEqual({
      winnersOnly: true,
    });
  });

  it("結果が無ければ空", async () => {
    vi.mocked(getChampionsleagueResultsByScheduleId).mockResolvedValue(null);

    expect(await getChampionsleagueLeagueViews(schedule)).toEqual({});
  });
});
