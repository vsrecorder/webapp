import { beforeEach, describe, expect, it, vi } from "vitest";

import { ChampionsleagueScheduleType } from "@app/types/championsleague_schedule";
import {
  getChampionsleagueResultsByScheduleId,
  groupEventsByLeagueType,
} from "@app/utils/championsleague";
import {
  championsleagueHeadlineWinner,
  getChampionsleagueDescriptions,
} from "@app/utils/championsleagueDescriptionServer";
import { getDeckSummaries } from "@app/utils/deckSummaryServer";

vi.mock("@app/utils/championsleague", async (original) => ({
  ...(await original<typeof import("@app/utils/championsleague")>()),
  getChampionsleagueResultsByScheduleId: vi.fn(),
  getOfficialEventsByIds: vi.fn(async () => ({})),
}));
vi.mock("@app/utils/deckSummaryServer", () => ({ getDeckSummaries: vi.fn(async () => ({})) }));

const schedule = (id: string) =>
  ({
    id,
    title: `大会 ${id}`,
    from_date: "2025-03-08T00:00:00+09:00",
    to_date: "2025-03-09T00:00:00+09:00",
  }) as unknown as ChampionsleagueScheduleType;

const eventResult = (id: number, leagueType: number, date: string, winner: string) => ({
  championsleague_schedule_id: "a",
  official_event_id: id,
  league_type: leagueType,
  date: new Date(`${date}T00:00:00+09:00`),
  event_detail_result_url: "",
  results: [{ player_id: "", player_name: winner, rank: 1, deck_code: `code-${id}` }],
});

beforeEach(() => {
  vi.mocked(getChampionsleagueResultsByScheduleId).mockReset();
  vi.mocked(getDeckSummaries).mockClear();
});

describe("getChampionsleagueDescriptions", () => {
  it("最上位の区分の最終日の優勝を載せ、デッキはその1件だけ引く", async () => {
    vi.mocked(getChampionsleagueResultsByScheduleId).mockResolvedValue({
      championsleague_schedule_id: "a",
      count: 3,
      event_results: [
        eventResult(1, 3, "2025-03-08", "シニア"),
        eventResult(2, 4, "2025-03-09", "二日目"),
        eventResult(3, 4, "2025-03-08", "一日目"),
      ],
    });

    const { a } = await getChampionsleagueDescriptions([schedule("a")]);

    expect(a).toContain("大会 aの結果です。マスターリーグの優勝は二日目選手。");
    expect(a).toContain("マスター・シニアの各リーグについて、");
    expect(getDeckSummaries).toHaveBeenCalledExactlyOnceWith(["code-2"]);
  });

  it("引けなかった大会・結果の無い大会は、ほかを巻き込まずに落とす", async () => {
    vi.mocked(getChampionsleagueResultsByScheduleId).mockImplementation(async (id) => {
      if (id === "down") throw new Error("down");
      if (id === "none") return null;
      return {
        championsleague_schedule_id: id,
        count: 1,
        event_results: [eventResult(1, 4, "2025-03-09", "優勝者")],
      };
    });

    const descriptions = await getChampionsleagueDescriptions(
      ["down", "none", "a"].map(schedule),
    );

    expect(Object.keys(descriptions)).toEqual(["a"]);
  });
});

describe("championsleagueHeadlineWinner", () => {
  const archetype = (deckCode: string, archetypeName: string, variantName: string | null) => ({
    deckCode,
    archetypeName,
    variantName,
    label: [archetypeName, variantName].filter(Boolean).join(" "),
    sprites: [],
  });

  it("要約文と同じ 1 件(最上位の区分の最終日)の、区分名とデッキの呼び名を返す", () => {
    const groups = groupEventsByLeagueType([
      eventResult(1, 3, "2025-03-08", "シニア"),
      eventResult(2, 4, "2025-03-09", "二日目"),
      eventResult(3, 4, "2025-03-08", "一日目"),
    ]);

    expect(
      championsleagueHeadlineWinner(
        groups,
        {},
        {
          "code-2": archetype("code-2", "ドラパルトex", "クラッシュハンマー型"),
          "code-3": archetype("code-3", "サーナイトex", null),
        },
      ),
    ).toEqual({ leagueTitle: "マスター", deckName: "ドラパルトex(クラッシュハンマー型)" });
  });

  it("分類が無ければ主なポケモンで呼び、それも無ければ空文字", () => {
    const groups = groupEventsByLeagueType([eventResult(2, 4, "2025-03-09", "優勝者")]);

    expect(
      championsleagueHeadlineWinner(
        groups,
        {
          "code-2": {
            code: "code-2",
            total: 60,
            mainPokemon: ["メガドリュウズex", "ゲノセクトex"],
            aceSpec: null,
            groups: [],
          },
        },
        {},
      ),
    ).toEqual({ leagueTitle: "マスター", deckName: "メガドリュウズex・ゲノセクトex" });
    expect(championsleagueHeadlineWinner(groups, {}, {})).toEqual({
      leagueTitle: "マスター",
      deckName: "",
    });
  });

  it("優勝がまだ無ければ null", () => {
    expect(championsleagueHeadlineWinner([], {}, {})).toBeNull();
    const noWinner = { ...eventResult(2, 4, "2025-03-09", "x"), results: [] };
    expect(championsleagueHeadlineWinner(groupEventsByLeagueType([noWinner]), {}, {})).toBeNull();
  });
});
