// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OfficialEventType } from "@app/types/official_event";

const getCityleagueEventsInTerm = vi.fn();
const getCityleagueWinners = vi.fn();

// 取得だけ差し替える(日付や期間の計算は実物を使う)
vi.mock("@app/utils/cityleague", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/cityleague")>()),
  getCityleagueEventsInTerm: (...args: unknown[]) => getCityleagueEventsInTerm(...args),
  getCityleagueSeasons: async () => [
    {
      id: "2027s2",
      title: "シティリーグ2027 シーズン2",
      from_date: "2026-12-05T00:00:00+09:00",
      to_date: "2027-01-17T00:00:00+09:00",
    },
  ],
  getEnvironments: async () => [],
  getAllCityleagueEventRefs: async () => [],
}));
vi.mock("@app/utils/cityleagueWinner", () => ({
  getCityleagueWinners: (...args: unknown[]) => getCityleagueWinners(...args),
}));

const { default: CityleagueRelatedSection } = await import(
  "@app/components/organisms/Cityleague/CityleagueRelatedSection"
);

// 上流は開催日を「JST 0:00 を UTC に直した値」で返す
function event(id: number, day: number, prefecture: string, shop: string): OfficialEventType {
  return {
    id,
    title: "シティリーグ2027 シーズン2",
    date: new Date(Date.UTC(2026, 11, day) - 9 * 60 * 60 * 1000).toISOString(),
    shop_name: shop,
    prefecture_name: prefecture,
    league_title: "オープン",
  } as unknown as OfficialEventType;
}

const SELF = event(10, 26, "大阪府", "自分の会場");
const MONTH = [
  SELF,
  event(11, 26, "東京都", "同じ日の東京の会場"),
  event(12, 26, "愛知県", "同じ日の愛知の会場"),
  event(5, 20, "大阪府", "前の週の大阪の会場"),
  event(6, 20, "福岡県", "関係の無い会場"),
];

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("CityleagueRelatedSection", () => {
  it("同じ日の他会場と、同じ都道府県の大会を、見出しを分けて並べる(自分と無関係な大会は出さない)", async () => {
    getCityleagueEventsInTerm.mockResolvedValue(MONTH);
    getCityleagueWinners.mockResolvedValue({});

    render(await CityleagueRelatedSection({ event: SELF }));

    // その月の大会を、開催月のページと同じ期間で引く
    expect(getCityleagueEventsInTerm).toHaveBeenCalledWith("2026-12-01", "2026-12-31");

    const sameDate = screen.getByRole("heading", {
      name: "2026年12月26日に開催された他のシティリーグ",
    }).parentElement!;
    expect(
      within(sameDate)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/cityleague_results/11", "/cityleague_results/12"]);

    const samePrefecture = screen.getByRole("heading", {
      name: "2026年12月に大阪府で開催されたシティリーグ",
    }).parentElement!;
    expect(
      within(samePrefecture)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/cityleague_results/5"]);

    expect(screen.queryByText("自分の会場")).toBeNull();
    expect(screen.queryByText("関係の無い会場")).toBeNull();
  });

  // 店舗名だけのリンクでは、リンク先で何のデッキが勝ったかが伝わらない
  it("リンクに優勝デッキを添える(取れた大会だけ)", async () => {
    getCityleagueEventsInTerm.mockResolvedValue(MONTH);
    getCityleagueWinners.mockResolvedValue({
      11: { playerName: "たろう", deckName: "ドラパルトex(カースドボム型)" },
    });

    render(await CityleagueRelatedSection({ event: SELF }));

    // 優勝デッキは、並べる大会のぶんだけ引く
    expect(
      (getCityleagueWinners.mock.calls[0][0] as OfficialEventType[]).map((e) => e.id),
    ).toEqual([11, 12, 5]);

    expect(screen.getByRole("link", { name: /同じ日の東京の会場/ }).textContent).toContain(
      "優勝：ドラパルトex(カースドボム型)（たろう選手）",
    );
    expect(screen.getByRole("link", { name: /同じ日の愛知の会場/ }).textContent).not.toContain(
      "優勝",
    );
  });

  it("並べる大会が無い見出しは出さず、まとめページへのリンクは出す", async () => {
    getCityleagueEventsInTerm.mockResolvedValue([SELF, event(11, 26, "東京都", "同じ日の会場")]);
    getCityleagueWinners.mockResolvedValue({});

    render(await CityleagueRelatedSection({ event: SELF }));

    expect(screen.queryByRole("heading", { name: /大阪府で開催された/ })).toBeNull();
    expect(
      screen.getByRole("link", { name: "2026年12月26日(土)の結果" }).getAttribute("href"),
    ).toBe("/cityleague_results/dates/2026-12-26");
    expect(
      screen.getByRole("link", { name: "シティリーグ2027 シーズン2" }).getAttribute("href"),
    ).toBe("/cityleague_results/seasons/2027s2");
  });

  it("店舗(会場)の分かる大会では、その店舗の結果の一覧へのリンクを先頭に出す", async () => {
    getCityleagueEventsInTerm.mockResolvedValue([SELF]);
    getCityleagueWinners.mockResolvedValue({});

    render(await CityleagueRelatedSection({ event: { ...SELF, shop_id: 18961 } }));

    const hubs = screen.getByRole("heading", { name: "まとめて結果を見る" }).parentElement!;
    const links = within(hubs).getAllByRole("link");

    expect(links[0].textContent).toBe("自分の会場の結果");
    expect(links[0].getAttribute("href")).toBe("/cityleague_results/shops/18961");
  });

  it("店舗の分からない大会では、店舗へのリンクを出さない", async () => {
    getCityleagueEventsInTerm.mockResolvedValue([SELF]);
    getCityleagueWinners.mockResolvedValue({});

    render(await CityleagueRelatedSection({ event: { ...SELF, shop_id: 0 } }));

    expect(screen.queryByRole("link", { name: "自分の会場の結果" })).toBeNull();
  });

  // 関連リンクは本文の付随物。取得に失敗しても、ページ本体を落とさない
  it("大会の一覧や優勝デッキが取れなくても、まとめページへのリンクは出す", async () => {
    getCityleagueEventsInTerm.mockRejectedValue(new Error("上流の障害"));
    getCityleagueWinners.mockRejectedValue(new Error("上流の障害"));

    render(await CityleagueRelatedSection({ event: SELF }));

    expect(screen.queryByRole("heading", { name: /開催された他のシティリーグ/ })).toBeNull();
    expect(screen.getByRole("link", { name: "2026年12月の結果" }).getAttribute("href")).toBe(
      "/cityleague_results/months/2026-12",
    );
  });
  it("分類が届いている大会では、バトラボの種類のページと、同じ大会・同じ開催日のページへ送る", async () => {
    getCityleagueEventsInTerm.mockResolvedValue(MONTH);
    getCityleagueWinners.mockResolvedValue({});

    render(
      await CityleagueRelatedSection({
        event: SELF,
        labArchetypes: [{ id: "dragapult-ex", name: "ドラパルトex" }],
      }),
    );

    const lab = screen.getByRole("heading", { name: "入賞デッキの種類をバトラボで見る" })
      .parentElement!;
    const links = within(lab).getAllByRole("link");

    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["ドラパルトex", "https://lab.vsrecorder.mobi/archetypes/dragapult-ex"],
      ["この大会のデッキ種類の内訳", "https://lab.vsrecorder.mobi/events/10"],
      [
        "2026年12月26日(土)の全会場のデッキ種類の内訳",
        "https://lab.vsrecorder.mobi/events/date/2026-12-26",
      ],
    ]);
    // 別タブで開き、リファラは渡す(noreferrer を付けない)
    for (const link of links) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener");
    }
  });

  it("分類が無い大会(旧シーズン・取り込み待ち)では、バトラボへのリンクを出さない", async () => {
    getCityleagueEventsInTerm.mockResolvedValue(MONTH);
    getCityleagueWinners.mockResolvedValue({});

    render(await CityleagueRelatedSection({ event: SELF }));

    expect(screen.queryByRole("heading", { name: "入賞デッキの種類をバトラボで見る" })).toBeNull();
    expect(
      screen
        .getAllByRole("link")
        .some((link) => link.getAttribute("href")?.startsWith("https://lab.vsrecorder.mobi")),
    ).toBe(false);
  });
});
