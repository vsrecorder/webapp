// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@app/auth", () => ({ auth: () => auth() }));
vi.mock("@app/components/organisms/Layout/FooterCanvasColor", () => ({ default: () => null }));
vi.mock("@app/components/organisms/Layout/FooterWithdrawLink", () => ({
  default: () => <button>退会</button>,
}));

const { default: Footer } = await import("@app/components/organisms/Layout/Footer");

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const hrefs = () =>
  screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"))
    .filter((href) => href?.startsWith("/"));

describe("Footer", () => {
  /*
   * フッターは未ログインでも読めるページのすべてに出る。ここに並ぶページは、サイトのどのページからも
   * 1回で行けることになるので、検索から開かれるページ(大会結果を探す5つの軸・使い方・対戦環境分析・
   * きずな)を落とさない。以前はシーズン・環境・大型大会・きずなが無かった。
   */
  it("未ログインでも読めるページへのリンクを、すべて並べる", async () => {
    auth.mockResolvedValue(null);
    render(await Footer());

    expect(hrefs()).toEqual([
      "/cityleague_results",
      "/cityleague_results/seasons",
      "/cityleague_results/environments",
      "/cityleague_results/months",
      "/cityleague_results/dates",
      "/cityleague_results/championsleagues",
      "/cityleague_results/upcoming",
      "/guide",
      "/deck_meta",
      "/kizuna",
      "/terms",
      "/privacy",
      "/policy",
      "/credits",
      "/citation",
    ]);
  });

  // robots.txt でクロールを止めているページ(/decks・/records・/users・/calendar)へは、
  // 全ページに出るフッターからはリンクしない
  it("ログインが要るページへはリンクしない", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    render(await Footer());

    for (const href of hrefs()) {
      expect(href).not.toMatch(/^\/(decks|records|users|calendar)(\/|$)/);
    }
  });

  it("退会の導線は、ログインしているときだけ出す", async () => {
    auth.mockResolvedValue(null);
    const { unmount } = render(await Footer());
    expect(screen.queryByRole("button", { name: "退会" })).toBeNull();
    unmount();

    auth.mockResolvedValue({ user: { id: "u1" } });
    render(await Footer());
    expect(screen.getByRole("button", { name: "退会" })).toBeTruthy();
  });
});
