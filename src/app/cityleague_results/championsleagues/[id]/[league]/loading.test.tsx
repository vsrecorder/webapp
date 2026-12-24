// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Loading from "./loading";

import { rememberChampionsleagueLeague } from "@app/utils/championsleagueLeagueSkeletonHint";

const route = vi.hoisted(() => ({ id: "", league: "" }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useParams: () => route,
  usePathname: () => `/cityleague_results/championsleagues/${route.id}/${route.league}`,
}));

// 固定バーは位置合わせに ResizeObserver を使う(jsdom には無い)。ここでは中身だけを見る
vi.mock("@app/components/molecules/PinnedBar", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

afterEach(cleanup);

function renderLeague(id: string, league: string) {
  route.id = id;
  route.league = league;
  return render(<Loading />).container;
}

// 入賞カードの骨格の数(順位ごとの節の中のカード)
const cards = (root: HTMLElement) => root.querySelectorAll("section .grid > *").length;

describe("大型大会の区分ページの骨格", () => {
  it("区分のことが分かっていれば、入賞カード以外は実物を出し、節の形も合わせる", () => {
    rememberChampionsleagueLeague("/cityleague_results/championsleagues/cl2025_tokyo/master", {
      scheduleTitle: "チャンピオンズリーグ2025 東京",
      leagueName: "マスターリーグ",
      term: "2025年3月8日 〜 2025年3月9日",
      venue: "幕張メッセ",
      resultCount: 6,
      deckCodeCount: 5,
      summary: "幕張メッセで開催されたチャンピオンズリーグ2025 東京（マスターリーグ）の結果です。",
      events: [
        {
          officialEventId: 1,
          heading: "マスターリーグ 1日目大会",
          label: "1日目大会",
          dateText: "2025年3月8日(土)",
          ranks: [1, 2, 3, 3],
        },
        {
          officialEventId: 2,
          heading: "マスターリーグ 2日目大会",
          label: "2日目大会",
          dateText: "2025年3月9日(日)",
          ranks: [1, 2],
        },
      ],
    });

    const root = renderLeague("cl2025_tokyo", "master");
    const text = root.textContent ?? "";

    expect(text).toContain("チャンピオンズリーグ2025 東京");
    expect(text).toContain("幕張メッセ");
    expect(text).toContain("入賞 6名");
    expect(text).toContain("デッキコード 5件");
    expect(text).toContain("（マスターリーグ）の結果です。");
    expect(text).toContain("マスターリーグ 2日目大会");
    expect(text).toContain("2025年3月9日(日) / 入賞 2名");
    // 1日目大会は 優勝・準優勝・ベスト4、2日目大会は 優勝・準優勝
    expect(root.querySelectorAll("section")).toHaveLength(5);
    expect(cards(root)).toBe(6);
    // 実体に差し替わる前後で見出しが二重にならないよう、見出し要素にはしない。押せるものも押せなくする
    expect(root.querySelector("h1, h2, h3")).toBeNull();
    expect(root.firstElementChild?.hasAttribute("inert")).toBe(true);
  });

  it("何も分からなければ、棒の形(優勝・準優勝・ベスト4・ベスト8)で出す", () => {
    const root = renderLeague("cl2020_unknown", "master");

    expect(root.textContent).not.toContain("入賞");
    expect(cards(root)).toBe(8);
  });
});
