// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import EnvironmentLoading from "../../environments/[id]/loading";
import SeasonLoading from "../../seasons/[id]/loading";
import ChampionsleagueLoading from "../../championsleagues/[id]/(index)/loading";
import MonthLoading from "./loading";

import { rememberCityleagueHub } from "@app/utils/cityleagueHubSkeletonHint";

const params = vi.hoisted(() => ({ month: "2026-09" }));
const path = vi.hoisted(() => ({ name: "/" }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useParams: () => params,
  usePathname: () => path.name,
}));

afterEach(() => {
  cleanup();
  path.name = "/";
});

describe("開催月・シーズン・環境のページの骨格", () => {
  it("開催月は URL から題まで分かる", () => {
    params.month = "2026-09";
    const { container } = render(<MonthLoading />);

    expect(container.textContent).toContain("2026年9月のシティリーグ入賞デッキ一覧");
  });

  it("月として読めない URL では、題の1行目を棒にする", () => {
    params.month = "2026-13";
    const { container } = render(<MonthLoading />);

    expect(container.textContent).not.toContain("2026");
    expect(container.textContent).toContain("シティリーグ入賞デッキ一覧");
  });

  it.each([
    ["開催月", <MonthLoading key="m" />, "開催月から探す", "MONTH"],
    ["シーズン", <SeasonLoading key="s" />, "シーズンから探す", "SEASON"],
    ["環境", <EnvironmentLoading key="e" />, "環境から探す", "ENVIRONMENT"],
  ])("%s: 戻るリンクとシェアのボタンは実物を出し、押せないようにする", (_, page, back, eyebrow) => {
    const { container } = render(page);

    expect(container.querySelector("[inert] a")?.textContent).toBe(back);
    expect(container.querySelectorAll("[inert] button")).toHaveLength(2);
    expect(container.textContent).toContain(eyebrow);
    expect(container.querySelector("h1")).toBeNull();
  });

  it("日ごとの大会数を覚えていれば、日付の見出しと行数をその月の形にする", () => {
    path.name = "/cityleague_results/months/2026-12";
    rememberCityleagueHub(path.name, {
      count: 63,
      days: [
        ["2026-12-23", 1],
        ["2026-12-20", 62],
      ],
    });
    const { container } = render(<MonthLoading />);

    expect(container.textContent).toContain("結果が登録されたシティリーグ 63件");
    expect(container.textContent).toContain("2026年12月23日1件");
    expect(container.textContent).toContain("2026年12月20日62件");
    // 最後の日は画面に収まるぶんだけ並べる
    const rows = [...container.querySelectorAll("section")].map(
      (section) => section.querySelectorAll("li").length,
    );
    expect(rows).toEqual([1, 15]);
  });

  // 行の高さを実体にそろえる。優勝の行(「優勝：ドラパルトex（○○選手）」)は分類の付くシーズンにだけ付く
  it.each([
    ["分類の付くシーズンの月", "/cityleague_results/months/2026-12", "2026-12-20", 3],
    ["分類の付く前の月", "/cityleague_results/months/2026-04", "2026-04-29", 2],
  ])("%sは、1行あたり棒を%4$s本並べる", (_, pathname, latestDate, bars) => {
    path.name = pathname;
    rememberCityleagueHub(path.name, { count: 2, days: [[latestDate, 2]] });
    const { container } = render(<MonthLoading />);

    const rows = [...container.querySelectorAll("li")];
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.querySelectorAll(":scope > span > span")).toHaveLength(bars);
    }
  });

  it("開催日が分からないうちは、優勝の行のぶんも取っておく", () => {
    const { container } = render(<MonthLoading />);

    expect(container.querySelector("li")?.querySelectorAll(":scope > span > span")).toHaveLength(3);
  });

  it("題と期間を覚えていれば、実物の文字で出す", () => {
    path.name = "/cityleague_results/environments/sv1";
    rememberCityleagueHub(path.name, {
      title: "スカーレットex/バイオレットex",
      subtitle: "2023年1月20日 〜 2023年3月9日",
    });
    const { container } = render(<EnvironmentLoading />);

    expect(container.textContent).toContain("『スカーレットex/バイオレットex』環境の");
    expect(container.textContent).toContain("2023年1月20日 〜 2023年3月9日");
  });
});

describe("大型大会のページの骨格", () => {
  it("URL から直接開いても、PJCS は長い大会名のぶんの場所を取る", () => {
    path.name = "/cityleague_results/championsleagues/pjcs2026";
    const { container } = render(<ChampionsleagueLoading />);

    expect(container.querySelector(".invisible")?.textContent).toBe(
      "ポケモンジャパンチャンピオンシップス2026",
    );
    expect(container.querySelectorAll("li")).toHaveLength(3);
  });

  it("覚えていれば、大会名と区分の数を実体に合わせる", () => {
    path.name = "/cityleague_results/championsleagues/cl2027_chiba";
    rememberCityleagueHub(path.name, {
      title: "チャンピオンズリーグ2027 千葉",
      count: 2,
      leagueDays: [1, 2],
    });
    const { container } = render(<ChampionsleagueLoading />);

    expect(container.textContent).toContain("チャンピオンズリーグ2027 千葉");
    expect(container.textContent).toContain("結果が登録されたリーグ区分 2件");
    expect(container.querySelectorAll("li")).toHaveLength(2);
  });

  it("要約文を覚えていれば、その文で行数を決める", () => {
    path.name = "/cityleague_results/championsleagues/cl2025_tokyo";
    rememberCityleagueHub(path.name, { description: "長い名前の優勝者まで入った要約文" });
    const { container } = render(<ChampionsleagueLoading />);

    const sizers = [...container.querySelectorAll(".invisible")].map((e) => e.textContent);
    expect(sizers).toContain("長い名前の優勝者まで入った要約文");
  });
});
