import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getCityleagueWinners,
  getCityleagueWinnersInTerm,
  termWinnerDecksSentence,
} from "@app/utils/cityleagueWinner";
import { getJson } from "@app/utils/coreApi";
import { getDeckArchetypesByCodes } from "@app/utils/deckArchetypeServer";
import { getDeckSummaries } from "@app/utils/deckSummaryServer";

import { OfficialEventType } from "@app/types/official_event";

vi.mock("@app/utils/coreApi", () => ({ getJson: vi.fn(), LIST_REVALIDATE_SECONDS: 300 }));
vi.mock("@app/utils/deckArchetypeServer", () => ({ getDeckArchetypesByCodes: vi.fn() }));
vi.mock("@app/utils/deckSummaryServer", () => ({ getDeckSummaries: vi.fn() }));

// 大会ID → 優勝者のデッキコードとシーズン
const RESULTS: Record<number, { schedule: string; code: string; player: string }> = {
  1115321: { schedule: "2027s1", code: "gLHng9-cjxplA-gQPggn", player: "さとりく" },
  952758: { schedule: "2026s4", code: "OLD111-OLD222-OLD333", player: "むかし" },
};

const events = Object.keys(RESULTS).map((id) => ({ id: Number(id) })) as OfficialEventType[];

// core-apiserver の /cityleague_results/winners?official_event_ids=… の応答(並べたイベントの1位だけ)
function winnersResponse(ids: number[]) {
  const winners = ids
    .filter((id) => RESULTS[id])
    .map((id) => ({
      official_event_id: id,
      cityleague_schedule_id: RESULTS[id].schedule,
      player_name: RESULTS[id].player,
      deck_code: RESULTS[id].code,
    }));
  return { count: winners.length, winners };
}

function idsOf(url: string): number[] {
  return new URL(url, "http://core").searchParams.get("official_event_ids")!.split(",").map(Number);
}

function mockSources({ archetypesFail = false } = {}) {
  vi.mocked(getJson).mockImplementation(async (url: string) => winnersResponse(idsOf(url)) as never);
  vi.mocked(getDeckSummaries).mockResolvedValue({
    "gLHng9-cjxplA-gQPggn": { mainPokemon: ["ドラパルトex"] },
    "OLD111-OLD222-OLD333": { mainPokemon: ["ケーシィ", "ユンゲラー"] },
  } as never);
  if (archetypesFail) {
    vi.mocked(getDeckArchetypesByCodes).mockRejectedValue(new Error("timeout"));
  } else {
    vi.mocked(getDeckArchetypesByCodes).mockResolvedValue({
      "gLHng9-cjxplA-gQPggn": {
        deckCode: "gLHng9-cjxplA-gQPggn",
        archetypeName: "ドラパルトex",
        variantName: "カーストボム型",
        label: "ドラパルトex カーストボム型",
        sprites: ["0887", "0477"],
      },
    });
  }
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("getCityleagueWinners", () => {
  it("分類が付くシーズンは個別ページと同じく「主デッキ名(型名)」で呼ぶ", async () => {
    // 以前は一覧だけ主なポケモン(「ドラパルトex」)で呼んでいて、個別ページと食い違っていた
    mockSources();
    const winners = await getCityleagueWinners(events);

    expect(winners[1115321]).toEqual({
      playerName: "さとりく",
      deckName: "ドラパルトex(カーストボム型)",
    });
  });

  it("分類が付く前のシーズンは主なポケモンで呼び、分類は照会しない", async () => {
    mockSources();
    const winners = await getCityleagueWinners(events);

    expect(winners[952758].deckName).toBe("ケーシィ・ユンゲラー");
    expect(getDeckArchetypesByCodes).toHaveBeenCalledWith(["gLHng9-cjxplA-gQPggn"]);
  });

  it("分類が取れなかったときは主なポケモンで呼び、一覧は落とさない", async () => {
    mockSources({ archetypesFail: true });
    const winners = await getCityleagueWinners(events);

    expect(winners[1115321].deckName).toBe("ドラパルトex");
    expect(winners[952758].deckName).toBe("ケーシィ・ユンゲラー");
  });

  // 以前は大会ごとに入賞者つきの結果を引いていた(大会ページ1枚で7回ほど、トップで100回)
  it("優勝者を1回の要求で引き、ID は重複を除いて昇順に並べる", async () => {
    mockSources();
    const shuffled = [{ id: 1115321 }, { id: 952758 }, { id: 1115321 }] as OfficialEventType[];

    await getCityleagueWinners(shuffled);

    expect(getJson).toHaveBeenCalledTimes(1);
    expect(getJson).toHaveBeenCalledWith(
      "/api/v1beta/cityleague_results/winners?official_event_ids=952758,1115321",
      300,
    );
  });

  it("core-apiserver の上限(100件)を超える大会は、100件ずつに分けて引く", async () => {
    mockSources();
    const many = Array.from({ length: 205 }, (_, i) => ({ id: 2000000 + i })) as OfficialEventType[];

    await getCityleagueWinners(many);

    expect(getJson).toHaveBeenCalledTimes(3);
    const sizes = vi.mocked(getJson).mock.calls.map(([url]) => idsOf(url as string).length);
    expect(sizes).toEqual([100, 100, 5]);
  });

  it("大会が無ければ要求しない", async () => {
    mockSources();

    expect(await getCityleagueWinners([])).toEqual({});
    expect(getJson).not.toHaveBeenCalled();
  });

  it("結果の無い大会は含めない", async () => {
    mockSources();
    const winners = await getCityleagueWinners([...events, { id: 999999 }] as OfficialEventType[]);

    expect(Object.keys(winners).map(Number).sort((a, b) => a - b)).toEqual([952758, 1115321]);
  });

  it("同じ大会に1位が2行あっても、先頭の1人だけを使う", async () => {
    mockSources();
    vi.mocked(getJson).mockResolvedValue({
      count: 2,
      winners: [
        { official_event_id: 952758, cityleague_schedule_id: "2026s4", player_name: "むかし", deck_code: "OLD111-OLD222-OLD333" },
        { official_event_id: 952758, cityleague_schedule_id: "2026s4", player_name: "二人目", deck_code: "OTHER1-OTHER2-OTHER3" },
      ],
    } as never);

    const winners = await getCityleagueWinners([{ id: 952758 }] as OfficialEventType[]);

    expect(winners[952758].playerName).toBe("むかし");
    expect(getDeckSummaries).toHaveBeenCalledWith(["OLD111-OLD222-OLD333"]);
  });

  it("取れなかったとき(無応答・この指定が入る前の 400)は空を返し、カード内訳も引かない", async () => {
    mockSources();
    vi.mocked(getJson).mockRejectedValue(new Error("400"));

    expect(await getCityleagueWinners(events)).toEqual({});
    expect(getDeckSummaries).not.toHaveBeenCalled();
  });

  it("形の違う応答は、優勝者が無いものとして扱う", async () => {
    mockSources();
    vi.mocked(getJson).mockResolvedValue({ error: "unexpected" } as never);

    expect(await getCityleagueWinners(events)).toEqual({});
  });
});

// 期間(開催月・シーズン・環境)の優勝者。core-apiserver の /cityleague_results/winners の応答から組む
const TERM_ROWS = [
  { official_event_id: 1170115, cityleague_schedule_id: "2027s2", player_name: "ソラ", deck_code: "AAAAAA-AAAAAA-AAAAAA" },
  { official_event_id: 1170116, cityleague_schedule_id: "2027s2", player_name: "リク", deck_code: "BBBBBB-BBBBBB-BBBBBB" },
  { official_event_id: 1170117, cityleague_schedule_id: "2027s2", player_name: "ウミ", deck_code: "CCCCCC-CCCCCC-CCCCCC" },
  // 選手名の取り込みが遅れている優勝者
  { official_event_id: 1170118, cityleague_schedule_id: "2027s2", player_name: "", deck_code: "DDDDDD-DDDDDD-DDDDDD" },
  // 分類が付く前のシーズン
  { official_event_id: 952758, cityleague_schedule_id: "2026s4", player_name: "むかし", deck_code: "OLD111-OLD222-OLD333" },
];

const archetype = (deckCode: string, archetypeName: string, variantName: string | null) => ({
  deckCode,
  archetypeName,
  variantName,
  label: variantName ? `${archetypeName} ${variantName}` : archetypeName,
  sprites: ["0887"],
});

const TERM_ARCHETYPES = {
  "AAAAAA-AAAAAA-AAAAAA": archetype("AAAAAA-AAAAAA-AAAAAA", "ドラパルトex", "カーストボム型"),
  "BBBBBB-BBBBBB-BBBBBB": archetype("BBBBBB-BBBBBB-BBBBBB", "ドラパルトex", null),
  "CCCCCC-CCCCCC-CCCCCC": archetype("CCCCCC-CCCCCC-CCCCCC", "サーナイトex", null),
  // 1170118 のデッキは索引にまだ無い
};

describe("getCityleagueWinnersInTerm", () => {
  it("期間の優勝者を1回の要求で引き、JST の暦日で期間を渡す", async () => {
    vi.mocked(getJson).mockResolvedValue({ count: TERM_ROWS.length, winners: TERM_ROWS });
    vi.mocked(getDeckArchetypesByCodes).mockResolvedValue(TERM_ARCHETYPES);

    await getCityleagueWinnersInTerm("2026-12-05T00:00:00+09:00", new Date("2027-01-16T15:00:00Z"));

    expect(getJson).toHaveBeenCalledTimes(1);
    expect(getJson).toHaveBeenCalledWith(
      "/api/v1beta/cityleague_results/winners?from_date=2026-12-05&to_date=2027-01-17",
      300,
    );
  });

  it("分類が付くシーズンは「主デッキ名(型名)」で呼び、それより前の大会は載せない", async () => {
    vi.mocked(getJson).mockResolvedValue({ count: TERM_ROWS.length, winners: TERM_ROWS });
    vi.mocked(getDeckArchetypesByCodes).mockResolvedValue(TERM_ARCHETYPES);

    const { byEventId } = await getCityleagueWinnersInTerm("2026-12-05", "2027-01-17");

    expect(byEventId[1170115]).toEqual({ playerName: "ソラ", deckName: "ドラパルトex(カーストボム型)" });
    expect(byEventId[1170116]).toEqual({ playerName: "リク", deckName: "ドラパルトex" });
    expect(byEventId[952758]).toBeUndefined();

    // 旧シーズンのデッキコードは照会しない。カード内訳(deckcard-api)も引かない
    expect(getDeckArchetypesByCodes).toHaveBeenCalledWith([
      "AAAAAA-AAAAAA-AAAAAA",
      "BBBBBB-BBBBBB-BBBBBB",
      "CCCCCC-CCCCCC-CCCCCC",
      "DDDDDD-DDDDDD-DDDDDD",
    ]);
    expect(getDeckSummaries).not.toHaveBeenCalled();
  });

  it("分類が付く前に終わった期間は、引きに行かない", async () => {
    // 2026 シーズン4(〜2026-05-06)。選手名だけの行を数百件足しても、検索で読まれる中身は増えない
    expect(await getCityleagueWinnersInTerm("2026-03-14", "2026-05-06")).toEqual({
      byEventId: {},
      decks: [],
    });

    expect(getJson).not.toHaveBeenCalled();
    expect(getDeckArchetypesByCodes).not.toHaveBeenCalled();
  });

  it("選手名もデッキの呼び名も無い優勝者は載せない", async () => {
    vi.mocked(getJson).mockResolvedValue({ count: TERM_ROWS.length, winners: TERM_ROWS });
    vi.mocked(getDeckArchetypesByCodes).mockResolvedValue(TERM_ARCHETYPES);

    const { byEventId } = await getCityleagueWinnersInTerm("2026-12-05", "2027-01-17");

    expect(byEventId[1170118]).toBeUndefined();
  });

  it("優勝デッキを主デッキごとに数え、多い順に返す", async () => {
    vi.mocked(getJson).mockResolvedValue({ count: TERM_ROWS.length, winners: TERM_ROWS });
    vi.mocked(getDeckArchetypesByCodes).mockResolvedValue(TERM_ARCHETYPES);

    const { decks } = await getCityleagueWinnersInTerm("2026-12-05", "2027-01-17");

    expect(decks.map(({ name, wins }) => [name, wins])).toEqual([
      ["ドラパルトex", 2],
      ["サーナイトex", 1],
    ]);
  });

  it("同じ大会に1位が2行あっても、先頭の1人だけを使う", async () => {
    vi.mocked(getJson).mockResolvedValue({
      count: 2,
      winners: [TERM_ROWS[0], { ...TERM_ROWS[1], official_event_id: TERM_ROWS[0].official_event_id }],
    });
    vi.mocked(getDeckArchetypesByCodes).mockResolvedValue(TERM_ARCHETYPES);

    const { byEventId, decks } = await getCityleagueWinnersInTerm("2026-12-05", "2027-01-17");

    expect(byEventId[1170115].playerName).toBe("ソラ");
    expect(decks).toEqual([expect.objectContaining({ name: "ドラパルトex", wins: 1 })]);
  });

  it("分類が取れなかったときは選手名だけで出す", async () => {
    vi.mocked(getJson).mockResolvedValue({ count: TERM_ROWS.length, winners: TERM_ROWS });
    vi.mocked(getDeckArchetypesByCodes).mockRejectedValue(new Error("timeout"));

    const { byEventId, decks } = await getCityleagueWinnersInTerm("2026-12-05", "2027-01-17");

    expect(byEventId[1170115]).toEqual({ playerName: "ソラ", deckName: "" });
    expect(decks).toEqual([]);
  });

  it("API がまだ無い(404)・失敗した・形が違うときは空を返し、まとめは落とさない", async () => {
    // getJson は 404 で null を返し、それ以外の失敗は例外にする
    vi.mocked(getJson).mockResolvedValueOnce(null);
    expect(await getCityleagueWinnersInTerm("2026-12-05", "2027-01-17")).toEqual({
      byEventId: {},
      decks: [],
    });

    vi.mocked(getJson).mockRejectedValueOnce(new Error("core-apiserver responded 500"));
    expect(await getCityleagueWinnersInTerm("2026-12-05", "2027-01-17")).toEqual({
      byEventId: {},
      decks: [],
    });

    vi.mocked(getJson).mockResolvedValueOnce({ count: 0, winners: null } as never);
    expect(await getCityleagueWinnersInTerm("2026-12-05", "2027-01-17")).toEqual({
      byEventId: {},
      decks: [],
    });

    expect(getDeckArchetypesByCodes).not.toHaveBeenCalled();
  });
});

describe("termWinnerDecksSentence", () => {
  const deck = (name: string, wins: number) => ({ name, wins });

  it("優勝の多い順に3つまで並べる", () => {
    expect(
      termWinnerDecksSentence([
        deck("ドラパルトex", 62),
        deck("メガルカリオex", 41),
        deck("サーナイトex", 30),
        deck("リザードンex", 12),
      ]),
    ).toBe("優勝が多いデッキはドラパルトex（62回）、メガルカリオex（41回）、サーナイトex（30回）。");
  });

  it("分類の付かない期間では何も足さない", () => {
    expect(termWinnerDecksSentence([])).toBe("");
  });
});
