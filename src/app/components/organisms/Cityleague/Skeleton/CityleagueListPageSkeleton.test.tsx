// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import CityleagueListPageSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueListPageSkeleton";
import { CityleagueResultSkeleton } from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultSkeleton";
import { CityleagueTab } from "@app/utils/cityleagueListPrefs";

afterEach(() => {
  cleanup();
  document.cookie = "cityleagueResultsSelectedTab=; path=/; max-age=0";
});

const page = (tab: CityleagueTab) => (
  <CityleagueListPageSkeleton initialTab={tab} browseSection={<nav>軸チップ</nav>} />
);

// 見えるチップの文字(骨格の下に見えない形で敷いたものは除く)
function visibleChips(root: HTMLElement) {
  return [...root.querySelectorAll("small")]
    .filter((e) => !e.closest("[aria-hidden]"))
    .map((e) => e.textContent);
}

describe("シティリーグ結果一覧の骨格", () => {
  it("タブは実物の文字で出し、選択中のタブとリーグ区分のチップをそろえる", () => {
    document.cookie = "cityleagueResultsSelectedTab=league_type_3; path=/";
    const { container } = render(page("league_type_3"));

    expect(container.textContent).toContain("オープンリーグシニアリーグジュニアリーグ");
    expect(container.querySelector(".shadow-small.bg-background")?.textContent).toBe(
      "シニアリーグ",
    );
    expect(visibleChips(container)).toEqual(["シニアリーグ", "シニアリーグ"]);
    expect(container.textContent).toContain("軸チップ");
  });

  it("サーバ描画の時点で、サーバが cookie から読んだタブになる", () => {
    const html = renderToString(page("league_type_2"));
    const root = document.createElement("div");
    root.innerHTML = html;

    expect(root.querySelector(".shadow-small.bg-background")?.textContent).toBe("ジュニアリーグ");
    expect(visibleChips(root)).toEqual(["ジュニアリーグ", "ジュニアリーグ"]);
  });

  it("先読みした骨格のタブが古くても、いま選んでいるタブに合わせる", () => {
    document.cookie = "cityleagueResultsSelectedTab=league_type_2; path=/";
    const { container } = render(page("league_type_1"));

    expect(container.querySelector(".shadow-small.bg-background")?.textContent).toBe(
      "ジュニアリーグ",
    );
  });
});

describe("大会カードの骨格", () => {
  it("リーグ区分が分からない場所では、リーグ名を読める形で出さない", () => {
    const { container } = render(<CityleagueResultSkeleton />);

    expect(visibleChips(container)).toEqual([]);
  });

  it("詳細ページへの文は実物を出すが、押せないようにする", () => {
    const { container } = render(<CityleagueResultSkeleton leagueType={1} />);

    expect(container.querySelector("[inert]")?.textContent).toContain(
      "このイベント結果の詳細ページを見る",
    );
    expect(container.querySelector("a")).toBeNull();
  });

  it("先頭の入賞カードは必ず優勝なので、順位の印と枠の色を実物で出す", () => {
    const { container } = render(<CityleagueResultSkeleton />);

    expect(container.textContent).toContain("🥇 優勝");
    expect(container.querySelector(".border-amber-400")).not.toBeNull();
  });

  it("開催日は、渡された場所でだけ文字にする", () => {
    const { container, rerender } = render(<CityleagueResultSkeleton />);
    expect(container.textContent).not.toContain("年");

    rerender(<CityleagueResultSkeleton dateText="2026年12月20日(日)" />);
    expect(container.textContent).toContain("2026年12月20日(日)");
  });
});
