// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import CityleagueHubPager from "@app/components/organisms/Cityleague/CityleagueHubPager";

afterEach(cleanup);

const OLDER = {
  href: "/cityleague_results/dates/2026-12-19",
  title: "2026年12月19日(土)",
  count: 31,
};
const NEWER = {
  href: "/cityleague_results/dates/2026-12-21",
  title: "2026年12月21日(月)",
  count: 5,
};

describe("CityleagueHubPager", () => {
  it("前と次のページへ、行き先の名前の入ったリンクを出す", () => {
    render(<CityleagueHubPager axis="開催日" older={OLDER} newer={NEWER} />);

    expect(screen.getByRole("navigation", { name: "前後の開催日" })).toBeTruthy();

    const older = screen.getByRole("link", { name: /前の開催日/ });
    expect(older.getAttribute("href")).toBe("/cityleague_results/dates/2026-12-19");
    // リンクの文言だけで行き先が分かる(日付と大会数)
    expect(older.textContent).toContain("2026年12月19日(土)");
    expect(older.textContent).toContain("31件");

    const newer = screen.getByRole("link", { name: /次の開催日/ });
    expect(newer.getAttribute("href")).toBe("/cityleague_results/dates/2026-12-21");
    expect(newer.textContent).toContain("2026年12月21日(月)");
  });

  it("最新のページでは前だけ、最初のページでは次だけを出す", () => {
    const { unmount } = render(<CityleagueHubPager axis="月" older={OLDER} />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /前の月/ })).toBeTruthy();
    unmount();

    render(<CityleagueHubPager axis="月" newer={NEWER} />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /次の月/ })).toBeTruthy();
  });

  it("前も次も無ければ(取れなかったときも)、枠ごと出さない", () => {
    const { container } = render(<CityleagueHubPager axis="シーズン" />);

    expect(container.innerHTML).toBe("");
  });

  it("大会数が分からなければ、件数は出さない", () => {
    render(<CityleagueHubPager axis="環境" older={{ href: "/a", title: "『環境A』環境" }} />);

    expect(screen.getByRole("link").textContent).not.toContain("件");
  });
});
