import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OfficialEventType } from "@app/types/official_event";
import { getCityleagueEventsInTerm, getEnvironments } from "@app/utils/cityleague";

// テストでは描画の外なので、React の cache を素通しにする(呼ぶたびに組み立てる)
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));

vi.mock("@app/utils/cityleague", () => ({
  getCityleagueEventsInTerm: vi.fn(),
  getEnvironments: vi.fn(),
}));

const { getCityleagueYearReview } = await import("@app/utils/cityleagueYearReviewServer");

const event = (date: string) =>
  ({
    date: `${date}T00:00:00+09:00`,
    league_title: "オープン",
    prefecture_id: 13,
    prefecture_name: "東京都",
    shop_id: 1,
  }) as unknown as OfficialEventType;

const term = (id: string, title: string, from: string, to: string) => ({
  id,
  title,
  from_date: `${from}T00:00:00+09:00` as unknown as Date,
  to_date: `${to}T00:00:00+09:00` as unknown as Date,
});

// バトラボの応答。優勝 wins 回のデッキが 1 つ
const labBody = (events: number, wins: number) => ({
  total: events * 16,
  events,
  rangeDays: { first: "2026-09-26", last: "2026-12-27" },
  archetypes: [{ id: "dragapult-ex", name: "ドラパルトex", wins, decks: wins * 10 }],
});

const fetchMock = vi.fn();

// 照会ごとに応答を決める。決めていない照会は 400(バトラボの索引に無い環境と同じ扱い)
function stubLab(responses: Record<string, unknown>) {
  fetchMock.mockImplementation(async (url: string) => {
    const query = url.split("?")[1];
    const body = responses[query];

    return body === undefined
      ? { ok: false, status: 400, json: async () => ({}) }
      : { ok: true, status: 200, json: async () => body };
  });
}

const queries = () => fetchMock.mock.calls.map(([url]) => String(url).split("?")[1]).sort();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.mocked(getCityleagueEventsInTerm).mockImplementation(async (from) =>
    String(from) === "2026-10-01" ? [event("2026-10-03"), event("2026-12-27")] : [],
  );
  vi.mocked(getEnvironments).mockResolvedValue([
    term("m7", "ハドウシーカー", "2026-11-27", "2027-02-18"),
    term("m6a", "30th CELEBRATION", "2026-09-16", "2026-11-26"),
    // 分類が始まる前に終わった環境は引かない
    term("m5", "むかしの環境", "2026-06-01", "2026-09-15"),
  ]);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

describe("getCityleagueYearReview", () => {
  it("大会は四半期ごとに取り、その年ぶんを数える", async () => {
    stubLab({});

    const review = await getCityleagueYearReview(2026);

    expect(vi.mocked(getCityleagueEventsInTerm).mock.calls).toEqual([
      ["2026-01-01", "2026-03-31"],
      ["2026-04-01", "2026-06-30"],
      ["2026-07-01", "2026-09-30"],
      ["2026-10-01", "2026-12-31"],
    ]);
    expect(review.events.total).toBe(2);
  });

  it("デッキは、分類のある期間ぜんぶ・環境ごと・月ごとにバトラボへ照会する", async () => {
    stubLab({
      "from=2026-09-26&to=2026-12-31": labBody(802, 271),
      "env=m6a&from=2026-09-26&to=2026-12-31": labBody(495, 185),
      "env=m7&from=2026-09-26&to=2026-12-31": labBody(307, 86),
      "from=2026-09-26&to=2026-09-30": labBody(67, 15),
      "from=2026-10-01&to=2026-10-31": labBody(263, 100),
      "from=2026-11-01&to=2026-11-30": labBody(165, 70),
      "from=2026-12-01&to=2026-12-31": labBody(307, 86),
    });

    const review = await getCityleagueYearReview(2026);

    expect(queries()).toEqual(
      [
        "from=2026-09-26&to=2026-12-31",
        "env=m6a&from=2026-09-26&to=2026-12-31",
        "env=m7&from=2026-09-26&to=2026-12-31",
        "from=2026-09-26&to=2026-09-30",
        "from=2026-10-01&to=2026-10-31",
        "from=2026-11-01&to=2026-11-30",
        "from=2026-12-01&to=2026-12-31",
      ].sort(),
    );
    expect(review.deck?.overall.events).toBe(802);
    // 環境は古い順
    expect(review.deck?.environments.map((environment) => environment.id)).toEqual(["m6a", "m7"]);
    expect(review.deck?.environments[0].title).toBe("30th CELEBRATION");
    expect(review.deck?.months.map((month) => month.month)).toEqual([9, 10, 11, 12]);
  });

  it("バトラボの索引に無い環境・取れなかった月は、その枠だけ出さない", async () => {
    stubLab({
      "from=2026-09-26&to=2026-12-31": labBody(802, 271),
      "env=m7&from=2026-09-26&to=2026-12-31": labBody(307, 86),
      "from=2026-12-01&to=2026-12-31": labBody(307, 86),
    });

    const review = await getCityleagueYearReview(2026);

    expect(review.deck?.environments.map((environment) => environment.id)).toEqual(["m7"]);
    expect(review.deck?.months.map((month) => month.month)).toEqual([12]);
  });

  it("バトラボから全体の集計が取れないときは、デッキの節ごと出さない(大会数は出す)", async () => {
    fetchMock.mockRejectedValue(new Error("timeout"));

    const review = await getCityleagueYearReview(2026);

    expect(review.deck).toBeNull();
    expect(review.events.total).toBe(2);
  });

  it("環境の一覧が取れなくても、全体と月ごとは出す", async () => {
    vi.mocked(getEnvironments).mockRejectedValue(new Error("upstream"));
    stubLab({
      "from=2026-09-26&to=2026-12-31": labBody(802, 271),
      "from=2026-10-01&to=2026-10-31": labBody(263, 100),
    });

    const review = await getCityleagueYearReview(2026);

    expect(review.deck?.overall.events).toBe(802);
    expect(review.deck?.environments).toEqual([]);
    expect(review.deck?.months.map((month) => month.month)).toEqual([10]);
  });
});
