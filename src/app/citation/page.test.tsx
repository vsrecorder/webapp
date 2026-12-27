// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Page from "./page";

describe("データの引用について(/citation)", () => {
  beforeEach(() => {
    vi.stubEnv("VSRECORDER_DOMAIN", "vsrecorder.mobi");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("見出し(h1)は 1 つで、節ごとに見出しがある", () => {
    render(<Page />);

    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
      "データの引用について",
    ]);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "出典を書けば、引用できます",
      "引用できるもの",
      "出典の書き方",
      "元になっている情報",
      "ご遠慮いただきたいこと",
      "内容の正確さについて",
      "お問い合わせ",
    ]);
  });

  // 一覧ページの下に出す一行(見出しと同じ題名・公開ドメインの URL)と同じ形で例を見せる
  it("出典の例は、開催日のページの実際の題名と URL", () => {
    render(<Page />);

    expect(
      screen.getByText(
        "出典: バトレコ「2026年12月26日(土)のシティリーグ入賞デッキ一覧」 https://vsrecorder.mobi/cityleague_results/dates/2026-12-26",
      ),
    ).toBeTruthy();
  });

  it("有料の記事・収益化している動画でも同じ条件だと書く", () => {
    const { container } = render(<Page />);

    expect(container.textContent).toContain("有料の記事や、収益化している動画でも同じです");
  });

  it("リンクは、未ログインでも読めるページと、問い合わせ先だけ", () => {
    render(<Page />);

    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/cityleague_results",
      "/deck_meta",
      "https://lab.vsrecorder.mobi",
      "/policy",
      "https://forms.gle/pN8vUF9sQMPnZWc5A",
      "https://x.com/vsrecorder_mobi",
    ]);
  });
});
