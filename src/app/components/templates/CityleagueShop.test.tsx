// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@heroui/react", () => ({ addToast: vi.fn() }));
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));

import CityleagueShop from "@app/components/templates/CityleagueShop";

import { OfficialEventType } from "@app/types/official_event";
import {
  CityleagueShopEventType,
  CityleagueShopType,
  summarizeCityleagueShopEvents,
} from "@app/utils/cityleagueShop";
import { CityleagueShopWinners } from "@app/utils/cityleagueShopServer";

const shop = (overrides: Partial<CityleagueShopType> = {}): CityleagueShopType => ({
  shop_id: 18961,
  shop_name: "GIRAFULL 広島店",
  prefecture_id: 34,
  prefecture_name: "広島県",
  address: "広島市中区紙屋町1丁目4－7",
  url: "https://www.example.com/hiroshima",
  event_shop_name: "GIRAFULL 広島ドンキ店",
  listed: true,
  event_count: 3,
  first_date: "2025-12-13T00:00:00+09:00",
  last_date: "2026-12-19T00:00:00+09:00",
  venue_address: "",
  current: null,
  ...overrides,
});

const event = (
  id: number,
  date: string,
  league_type = 1,
): CityleagueShopEventType => ({
  official_event_id: id,
  cityleague_schedule_id: "2027s2",
  league_type,
  date: `${date}T00:00:00+09:00`,
  player_name: `選手${id}`,
  deck_code: `code-${id}`,
});

const events = [event(3, "2026-12-19"), event(2, "2026-10-11", 3), event(1, "2025-12-13")];

const winners: CityleagueShopWinners = {
  byEventId: {
    3: { playerName: "選手3", deckName: "ドラパルトex" },
    2: { playerName: "選手2", deckName: "" },
  },
  decks: [{ name: "ドラパルトex", spriteId: "0887", wins: 2 }],
  classifiedEvents: 2,
};

const scheduled = [
  {
    id: 1170700,
    date: "2027-01-16T00:00:00+09:00",
    started_at: "2027-01-16T10:00:00+09:00",
    league_title: "オープン",
  } as unknown as OfficialEventType,
];

const otherShops = [
  shop({ shop_id: 14771, shop_name: "カードボックス 福山店", event_count: 56 }),
];

function renderShop(props: Partial<Parameters<typeof CityleagueShop>[0]> = {}) {
  return render(
    <CityleagueShop
      shop={shop()}
      summary={summarizeCityleagueShopEvents(events)}
      winners={winners}
      scheduled={scheduled}
      otherShops={otherShops}
      {...props}
    />,
  );
}

beforeEach(() => {
  vi.stubEnv("VSRECORDER_DOMAIN", "vsrecorder.mobi");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("CityleagueShop", () => {
  it("見出し(h1)は 1 つで、書き出しに店舗・期間・大会数と、優勝の多いデッキを文で出す", () => {
    const { container } = renderShop();

    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
      "GIRAFULL 広島店のシティリーグ結果",
    ]);
    expect(container.textContent).toContain(
      "広島県のGIRAFULL 広島店で開催されたシティリーグの結果一覧です。2025年12月から2026年12月までの3大会",
    );
    expect(container.textContent).toContain(
      "デッキの種類が分かる直近の2大会では、優勝が多いのはドラパルトex（2回）です。",
    );
    expect(container.textContent).toContain("リーグ別：オープンリーグ 2大会 / シニアリーグ 1大会");
  });

  it("店舗の情報に、名称・大会での表記・所在地・店舗のサイトを出す", () => {
    renderShop();

    const section = screen.getByRole("heading", { name: "店舗・会場の情報" }).closest("section")!;

    expect(section.textContent).toContain("大会での表記GIRAFULL 広島ドンキ店");
    expect(section.textContent).toContain("所在地広島県広島市中区紙屋町1丁目4－7");

    // 店舗のサイトは別のタブで開き、評価を渡さない
    const site = within(section).getByRole("link");
    expect(site.textContent).toBe("example.com");
    expect(site.getAttribute("href")).toBe("https://www.example.com/hiroshima");
    expect(site.getAttribute("target")).toBe("_blank");
    expect(site.getAttribute("rel")).toBe("noopener nofollow");

    expect(section.textContent).toContain("バトレコは、店舗が運営するサイトではありません。");
    expect(section.textContent).not.toContain("公式サイトの店舗一覧に載っていません");
  });

  it("店舗の外の会場で開いた店舗では、所在地とは別に直近の会場を出す", () => {
    renderShop({ shop: shop({ venue_address: "広島県広島市中区基町5-25 イベントホール" }) });

    const section = screen.getByRole("heading", { name: "店舗・会場の情報" }).closest("section")!;

    expect(section.textContent).toContain("所在地広島県広島市中区紙屋町1丁目4－7");
    expect(section.textContent).toContain("直近の会場広島県広島市中区基町5-25 イベントホール");
    expect(section.textContent).toContain("店舗の外の会場で開催されたか、店舗が移転したためです。");
  });

  it("大会の表記へ読み替えた店舗では、公式サイトにいま載っている名前と所在地を断る", () => {
    renderShop({
      shop: shop({
        shop_name: "TSUTAYA JR尼崎駅前店",
        event_shop_name: "TSUTAYA　JR尼崎駅前店",
        prefecture_id: 28,
        prefecture_name: "兵庫県",
        address: "尼崎市潮江1丁目4番5号",
        url: "",
        current: { name: "TSUTAYA 阪急伊丹駅前店", address: "兵庫県伊丹市中央1丁目1番1号" },
      }),
    });

    expect(
      screen.getByRole("heading", { level: 1, name: "TSUTAYA JR尼崎駅前店のシティリーグ結果" }),
    ).toBeTruthy();

    const section = screen.getByRole("heading", { name: "店舗・会場の情報" }).closest("section")!;

    expect(section.textContent).toContain("名称TSUTAYA JR尼崎駅前店");
    expect(section.textContent).toContain("所在地兵庫県尼崎市潮江1丁目4番5号");
    expect(section.textContent).not.toContain("大会での表記");
    expect(section.textContent).not.toContain("直近の会場");
    expect(section.textContent).toContain(
      "公式サイトの店舗一覧には、いまは「TSUTAYA 阪急伊丹駅前店」（兵庫県伊丹市中央1丁目1番1号）として載っています。",
    );
    // 店舗のサイトは今の店舗のものなので出さない
    expect(within(section).queryByRole("link")).toBeNull();
  });

  it("表記が同じ・サイトが無い・住所が無い店舗では、その行を出さない", () => {
    renderShop({
      shop: shop({
        event_shop_name: "GIRAFULL　広島店",
        url: "javascript:alert(1)",
        address: "",
        prefecture_id: 0,
        prefecture_name: "不明",
      }),
      otherShops: [],
    });

    const section = screen.getByRole("heading", { name: "店舗・会場の情報" }).closest("section")!;

    expect(section.textContent).not.toContain("大会での表記");
    expect(section.textContent).not.toContain("所在地");
    expect(section.textContent).not.toContain("直近の会場");
    expect(section.textContent).not.toContain("として載っています");
    expect(within(section).queryByRole("link")).toBeNull();
    // 都道府県が分からなければ、索引の先頭へ送る
    expect(screen.getByRole("link", { name: "店舗の一覧を見る" }).getAttribute("href")).toBe(
      "/cityleague_results/shops",
    );
    expect(screen.queryByRole("heading", { name: /のほかの店舗/ })).toBeNull();
  });

  it("公式サイトの店舗一覧から外れた店舗では、そのことを断る", () => {
    renderShop({ shop: shop({ listed: false }) });

    expect(
      screen.getByRole("heading", { name: "店舗・会場の情報" }).closest("section")!.textContent,
    ).toContain("いまは公式サイトの店舗一覧に載っていません");
  });

  it("これまでの大会は年ごとに並べ、行から個別ページへ送る。優勝は分かるぶんだけ添える", () => {
    renderShop();

    const section = screen.getByRole("heading", { name: "これまでの大会" }).closest("section")!;

    expect(
      within(section)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(["2026年2大会", "2025年1大会"]);

    const links = within(section).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/cityleague_results/3",
      "/cityleague_results/2",
      "/cityleague_results/1",
    ]);
    expect(links[0].textContent).toBe("12月19日(土)オープンリーグ優勝：ドラパルトex（選手3選手）");
    // 分類の無い大会は選手名だけ、優勝者の分からない大会は行だけ
    expect(links[1].textContent).toBe("10月11日(日)シニアリーグ優勝：選手2選手");
    expect(links[2].textContent).toBe("12月13日(土)オープンリーグ");
  });

  it("開催予定の大会があれば、開催情報のページへ送る。無ければ節ごと出さない", () => {
    renderShop();

    const section = screen
      .getByRole("heading", { name: "開催予定のシティリーグ" })
      .closest("section")!;
    const link = within(section).getByRole("link");

    expect(link.getAttribute("href")).toBe("/cityleague_results/1170700");
    expect(link.textContent).toBe("2027年1月16日(土)オープンリーグ / 10:00〜");

    cleanup();
    renderShop({ scheduled: [] });
    expect(screen.queryByRole("heading", { name: "開催予定のシティリーグ" })).toBeNull();
  });

  it("同じ都道府県のほかの店舗と、索引のその都道府県へ送る", () => {
    renderShop();

    const section = screen.getByRole("heading", { name: "広島県のほかの店舗" }).closest("section")!;
    const link = within(section).getByRole("link");

    expect(link.getAttribute("href")).toBe("/cityleague_results/shops/14771");
    expect(link.textContent).toBe("カードボックス 福山店56大会");

    expect(
      screen.getByRole("link", { name: "広島県の店舗をすべて見る" }).getAttribute("href"),
    ).toBe("/cityleague_results/shops#pref-34");
  });

  it("戻る先は店舗の索引で、いちばん下に出典の一行を出す", () => {
    const { container } = renderShop();

    expect(screen.getByRole("link", { name: /店舗から探す/ }).getAttribute("href")).toBe(
      "/cityleague_results/shops",
    );
    expect(container.textContent).toContain(
      "出典: バトレコ「GIRAFULL 広島店のシティリーグ結果」 https://vsrecorder.mobi/cityleague_results/shops/18961",
    );
  });
});
