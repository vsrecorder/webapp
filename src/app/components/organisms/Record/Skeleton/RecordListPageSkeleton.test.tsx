// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import RecordListEmpty from "@app/components/organisms/Record/RecordListEmpty";
import RecordListPageSkeleton from "@app/components/organisms/Record/Skeleton/RecordListPageSkeleton";
import { RECORDS_TABS, RecordsTab } from "@app/utils/recordListPrefs";

const search = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search.value),
}));
vi.mock("@app/components/organisms/Record/Filter/RecordListFilterBarSkeleton", () => ({
  default: () => <div data-testid="filter-bar" />,
}));
vi.mock("@app/components/atoms/Floating/FloatingButtonClearance", () => ({ default: () => null }));

beforeEach(() => {
  search.value = "";
});
afterEach(() => {
  cleanup();
  for (const name of ["recordListShape", "recordsSelectedTab"]) {
    document.cookie = `${name}=; path=/; max-age=0`;
  }
});

function show(shape?: string, tab: RecordsTab = "all") {
  if (shape) document.cookie = `recordListShape=${shape}; path=/`;
  document.cookie = `recordsSelectedTab=${tab}; path=/`;
  const { container } = render(<RecordListPageSkeleton initialTab={tab} initialShape={shape} />);
  // 並びを文字にする: M=月の見出し C=カード
  const kinds = [...container.querySelector(".grid")!.children]
    .map((e) => (e.className.includes("col-span-1") ? "M" : "C"))
    .join("");
  return { container, kinds, bar: screen.queryByTestId("filter-bar") !== null };
}

// 骨格で読める文(箱の中と、棒の下に見えない形で敷いた文は除く)
function readableText(root: HTMLElement) {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[aria-hidden], .invisible").forEach((e) => e.remove());
  return copy.textContent;
}
const TABS_TEXT = "すべて公式イベントTonamel自由形式";

describe("記録一覧の骨格", () => {
  it("覚えていなければ既定の並び", () => {
    expect(show().kinds).toBe("MCCCCMCCCC");
  });

  it("前に開いたときの枚数と、月の区切りに合わせる", () => {
    expect(show("OoTu.-.-.-").kinds).toBe("MCCMCC");
  });

  it("タブごとの形を使い、選択中のタブの文字を濃くする", () => {
    const { kinds, container } = show("OoTu.-.T.-", "tonamel");
    expect(kinds).toBe("MC");
    expect(container.querySelector(".shadow-small")?.textContent).toBe("Tonamel");
  });

  it("サーバ描画の時点で、サーバが読んだ値の形になる", () => {
    const html = renderToString(
      <RecordListPageSkeleton initialTab="all" initialShape="OO.-.-.-" />,
    );
    expect(html.match(/py-3\.5/g)).toHaveLength(2);
    expect(html).toContain("公式イベント");
  });

  it("記録が1件も無い人には、絞り込みバーを出さず案内の骨格を出す", () => {
    const { kinds, bar, container } = show("e.e.e.e");
    expect(kinds).toBe("");
    expect(bar).toBe(false);
    // 古い値で「0件」と読ませない。中のリンク・ボタンには触れない
    expect(readableText(container)).toBe(TABS_TEXT);
    container
      .querySelectorAll("a,button")
      .forEach((e) => expect(e.closest("[inert]")).not.toBeNull());
  });

  it("選んでいるタブだけ0件なら、絞り込みバーは残す", () => {
    expect(show("T.e.T.e", "official")).toMatchObject({ kinds: "", bar: true });
  });

  it("絞り込みの条件付きで開いたときは、覚えた形を使わない", () => {
    search.value = "reg=1";
    expect(show("e.e.e.e")).toMatchObject({ kinds: "MCCCCMCCCC", bar: true });
  });
});

describe("0件の案内", () => {
  it("骨格と実体で同じ中身を敷く(高さをそろえるため)", () => {
    for (const tab of RECORDS_TABS) {
      const real = render(<RecordListEmpty eventType={tab} />).container.textContent;
      cleanup();
      expect(render(<RecordListEmpty eventType={tab} skeleton />).container.textContent).toBe(real);
      cleanup();
    }
  });
});
