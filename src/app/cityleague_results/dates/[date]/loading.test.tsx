// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import Loading from "./loading";

import { rememberCityleagueDate } from "@app/utils/cityleagueDateSkeletonHint";

const params = vi.hoisted(() => ({ date: "" }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useParams: () => params,
}));

afterEach(cleanup);

function renderDate(date: string) {
  params.date = date;
  return render(<Loading />).container;
}

const cards = (root: HTMLElement) =>
  (root.textContent ?? "").split("このイベント結果の詳細ページを見る").length - 1;

// 見える文字だけ(大きさを取るために見えない形で敷いたものは除く)
function visibleText(root: HTMLElement) {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[aria-hidden]").forEach((e) => e.remove());
  return copy.textContent ?? "";
}

describe("開催日ページの骨格", () => {
  it("URL から直接開いたときも、日付で決まるものは実物を出す", () => {
    params.date = "2026-12-20";
    const root = document.createElement("div");
    root.innerHTML = renderToString(<Loading />);
    const text = visibleText(root);

    expect(text).toContain("開催日から探す");
    expect(text).toContain("DATE");
    expect(text).toContain("2026年12月20日(日)のシティリーグ入賞デッキ一覧");
    expect(text).toContain("🥇 優勝");
    expect(text).toContain("2026年12月のシティリーグ結果");
    expect(root.querySelector('[aria-label="このページのリンクをコピーする"]')).not.toBeNull();
    // 分からないリーグと件数は出さない
    expect(text).not.toMatch(/オープン|シニア|ジュニア|\d件/);
    expect(cards(root)).toBe(2);
  });

  it("件数を覚えていれば、タブ・合計・カードの枚数・リーグのチップをその日の形にする", () => {
    rememberCityleagueDate("2026-12-13", {
      counts: [
        { leagueTitle: "シニア", count: 1 },
        { leagueTitle: "ジュニア", count: 3 },
      ],
      leads: [{ shopName: "ポケモンカードステーション・とても長い名前の店", environment: "ハドウシーカー" }],
    });
    const root = renderDate("2026-12-13");
    const text = visibleText(root);

    expect(text).toContain("シニア 1件");
    expect(text).toContain("ジュニア 3件");
    expect(text).toContain("結果が登録されたシティリーグ 4件");
    expect(text).toContain("シニアリーグ");
    // 店舗名と環境名は、折り返しまで合うように実体と同じ文字を出す
    expect(text).toContain("とても長い名前の店");
    expect(text).not.toContain("ポケモンカードステーション");
    expect(text).toContain("『ハドウシーカー』");
    // 先頭のタブの大会が1件なら、カードも1枚
    expect(cards(root)).toBe(1);
  });

  it("別の日の件数は使わない", () => {
    rememberCityleagueDate("2026-12-06", {
      counts: [{ leagueTitle: "オープン", count: 1 }],
      leads: [],
    });
    const root = renderDate("2026-12-05");

    expect(visibleText(root)).not.toContain("オープン");
    expect(cards(root)).toBe(2);
  });

  it("骨格のリンクとボタンはどれも押せない。見出し(h1)も置かない", () => {
    const root = renderDate("2026-12-20");

    const controls = root.querySelectorAll("a, button");
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) expect(control.closest("[inert]")).not.toBeNull();
    expect(root.querySelector("h1")).toBeNull();
  });

  it("日付として読めない URL では、日付と月のリンクを出さない", () => {
    const root = renderDate("abc");

    expect(root.textContent).not.toContain("abc");
    expect(root.textContent).not.toContain("のシティリーグ結果");
    expect(visibleText(root)).toContain("シティリーグ入賞デッキ一覧");
  });
});
