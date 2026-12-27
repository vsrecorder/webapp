// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@app/auth", () => ({ auth: () => auth() }));
vi.mock("@app/components/organisms/Layout/FooterCanvasColor", () => ({ default: () => null }));
vi.mock("@app/components/organisms/Layout/FooterWithdrawLink", () => ({
  default: () => <button>退会</button>,
}));

const { default: Footer } = await import("@app/components/organisms/Layout/Footer");

// 年ごとのまとめへのリンクは日付で年が決まるので、時計を止める
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T12:00:00+09:00"), toFake: ["Date"] });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.useRealTimers();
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
      "/cityleague_results/shops",
      "/cityleague_results/championsleagues",
      "/cityleague_results/upcoming",
      "/cityleague_results/years/2026",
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

  // 年が明けた直後は大会がほとんど無いので、1 月のあいだは前の年のまとめを指す
  it("年ごとのまとめへのリンクは、1 月のあいだは前の年", async () => {
    vi.setSystemTime(new Date("2027-01-15T12:00:00+09:00"));
    auth.mockResolvedValue(null);
    render(await Footer());

    expect(screen.getByRole("link", { name: "2026年のまとめ" }).getAttribute("href")).toBe(
      "/cityleague_results/years/2026",
    );
  });
});
