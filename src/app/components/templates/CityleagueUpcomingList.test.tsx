// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import TemplateCityleagueUpcomingList from "@app/components/templates/CityleagueUpcomingList";

import { CityleagueUpcomingDateGroup } from "@app/utils/cityleagueUpcomingList";

afterEach(cleanup);

const groups: CityleagueUpcomingDateGroup[] = [
  {
    dateParam: "2027-01-09",
    dateText: "2027年1月9日(土)",
    rows: [
      { id: 11, shopName: "北の店", detail: "北海道 / オープンリーグ / 10:00〜" },
      { id: 12, shopName: "東の店", detail: "東京都 / シニアリーグ / 10:00〜" },
    ],
  },
  {
    dateParam: "2027-01-10",
    dateText: "2027年1月10日(日)",
    rows: [{ id: 21, shopName: "西の店", detail: "大阪府 / オープンリーグ / 11:00〜" }],
  },
];

describe("TemplateCityleagueUpcomingList", () => {
  it("見出しと件数、開催日ごとの節を出す", () => {
    render(<TemplateCityleagueUpcomingList groups={groups} />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("開催予定のシティリーグ");
    expect(screen.getByText("開催予定のシティリーグ 3件")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h2) => h2.textContent)).toEqual([
      "2027年1月9日(土)2大会",
      "2027年1月10日(日)1大会",
    ]);
  });

  it("大会ごとに、個別ページへのリンクを 1 つ出す", () => {
    const { container } = render(<TemplateCityleagueUpcomingList groups={groups} />);

    const rows = Array.from(container.querySelectorAll("section li a")).map((anchor) => [
      anchor.getAttribute("href"),
      anchor.textContent,
    ]);
    expect(rows).toEqual([
      ["/cityleague_results/11", "北の店北海道 / オープンリーグ / 10:00〜"],
      ["/cityleague_results/12", "東の店東京都 / シニアリーグ / 10:00〜"],
      ["/cityleague_results/21", "西の店大阪府 / オープンリーグ / 11:00〜"],
    ]);
  });

  it("日付の索引のリンクは、どれもページの中にある節へ飛ぶ", () => {
    const { container } = render(<TemplateCityleagueUpcomingList groups={groups} />);

    const index = within(screen.getByRole("navigation", { name: "開催日から選ぶ" })).getAllByRole(
      "link",
    );
    expect(index.map((link) => link.textContent)).toEqual(["1/9(土)2", "1/10(日)1"]);
    for (const link of index) {
      expect(container.querySelector(`section${link.getAttribute("href")}`)).not.toBeNull();
    }
  });

  it("予定が無いときは、無いと伝えて、これまでの結果へ送る", () => {
    render(<TemplateCityleagueUpcomingList groups={[]} />);

    expect(screen.getAllByText(/開催予定はありません/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("navigation", { name: "開催日から選ぶ" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "これまでのシティリーグ結果を見る" }).getAttribute("href"),
    ).toBe("/cityleague_results");
  });
});
