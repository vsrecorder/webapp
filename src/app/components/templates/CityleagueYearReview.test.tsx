// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@heroui/react", () => ({ addToast: vi.fn() }));
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));

import CityleagueYearReview from "@app/components/templates/CityleagueYearReview";

import { YearDeckSummary, summarizeYearEvents } from "@app/utils/cityleagueYearReview";
import { CityleagueYearReview as YearReview } from "@app/utils/cityleagueYearReviewServer";

const event = (date: string, prefecture_id: number, prefecture_name: string) => ({
  date: `${date}T00:00:00+09:00` as unknown as Date,
  league_title: "オープン",
  prefecture_id,
  prefecture_name,
  shop_id: prefecture_id,
});

const events = summarizeYearEvents(2026, [
  event("2026-01-03", 13, "東京都"),
  event("2026-10-03", 13, "東京都"),
  event("2026-12-27", 27, "大阪府"),
]);

const deckSummary = (eventCount: number): YearDeckSummary => ({
  events: eventCount,
  decks: eventCount * 16,
  firstDate: "2026-09-26",
  lastDate: "2026-12-27",
  rows: [
    { id: "dragapult-ex", name: "ドラパルトex", sprites: ["0887"], wins: 20, decks: 300 },
    { id: "mega-lucario-ex", name: "メガルカリオex", sprites: ["0448"], wins: 5, decks: 80 },
    // 優勝の無いデッキはランキングに出さない
    { id: "no-win", name: "優勝なしのデッキ", sprites: [], wins: 0, decks: 40 },
  ],
});

const review: YearReview = {
  year: 2026,
  events,
  deck: {
    overall: deckSummary(80),
    environments: [{ id: "m7", title: "ハドウシーカー", summary: deckSummary(30) }],
    months: [{ monthKey: "2026-12", month: 12, summary: deckSummary(30) }],
  },
};

beforeEach(() => {
  vi.stubEnv("VSRECORDER_DOMAIN", "vsrecorder.mobi");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("CityleagueYearReview", () => {
  it("見出し(h1)は 1 つで、書き出しに大会数と最多優勝のデッキを文で出す", () => {
    const { container } = render(<CityleagueYearReview review={review} />);

    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
      "2026年のシティリーグまとめ",
    ]);
    expect(container.textContent).toContain("全国2都道府県で3大会です（12月27日開催分まで）");
    expect(container.textContent).toContain("ドラパルトexが20回（25.0%）で最多優勝でした");
  });

  it("月ごとの大会数は 12 か月を並べ、大会のある月だけその月のページへ送る", () => {
    render(<CityleagueYearReview review={review} />);

    const section = screen.getByRole("heading", { name: "月ごとの大会数" }).closest("section")!;
    expect(within(section).getAllByRole("listitem")).toHaveLength(12);
    expect(
      within(section)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "/cityleague_results/months/2026-01",
      "/cityleague_results/months/2026-10",
      "/cityleague_results/months/2026-12",
    ]);
    expect(within(section).getAllByText("開催なし")).toHaveLength(9);
  });

  it("優勝デッキランキングは優勝のあるデッキだけを並べ、名前からバトラボの種類のページへ送る", () => {
    render(<CityleagueYearReview review={review} />);

    const section = screen.getByRole("heading", { name: "優勝デッキランキング" }).closest("section")!;
    const links = within(section).getAllByRole("link");

    expect(links.map((link) => link.textContent)).toEqual(["ドラパルトex", "メガルカリオex"]);
    expect(links[0].getAttribute("href")).toBe("https://lab.vsrecorder.mobi/archetypes/dragapult-ex");
    expect(section.textContent).toContain("優勝 20回（25.0%）");
    expect(section.textContent).toContain("入賞 300デッキ（23.4%）");
    expect(section.textContent).not.toContain("優勝なしのデッキ");
  });

  it("環境ごと・月ごとの枠は、その環境・月のページへ送る", () => {
    render(<CityleagueYearReview review={review} />);

    expect(
      screen.getByRole("link", { name: /『ハドウシーカー』環境/ }).getAttribute("href"),
    ).toBe("/cityleague_results/environments/m7");

    const months = screen.getByRole("heading", { name: "月ごとの優勝デッキ" }).closest("section")!;
    expect(within(months).getByRole("link", { name: /12月/ }).getAttribute("href")).toBe(
      "/cityleague_results/months/2026-12",
    );
  });

  it("デッキの集計が無いときは、デッキの節を出さず、表示できないと書く", () => {
    const { container } = render(<CityleagueYearReview review={{ ...review, deck: null }} />);

    expect(screen.queryByRole("heading", { name: "優勝デッキランキング" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "環境ごとの優勝デッキ" })).toBeNull();
    expect(screen.getByRole("heading", { name: "月ごとの大会数" })).toBeTruthy();
    expect(container.textContent).toContain("デッキの集計は、いま表示できません");
  });

  it("いちばん下に、このページの出典の一行を出す", () => {
    render(<CityleagueYearReview review={review} />);

    expect(
      screen.getByText(
        "出典: バトレコ「2026年のシティリーグまとめ」 https://vsrecorder.mobi/cityleague_results/years/2026",
      ),
    ).toBeTruthy();
  });
});
