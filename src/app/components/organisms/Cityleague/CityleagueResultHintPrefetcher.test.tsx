// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import CityleagueResultHintPrefetcher from "@app/components/organisms/Cityleague/CityleagueResultHintPrefetcher";

import { prefetchCityleagueResultHint } from "@app/utils/cityleagueResultSkeletonHint";

vi.mock("@app/utils/cityleagueResultSkeletonHint", async (original) => ({
  ...(await original<typeof import("@app/utils/cityleagueResultSkeletonHint")>()),
  prefetchCityleagueResultHint: vi.fn(),
}));

// 波かっこを外すとモックが戻り値になり、vitest が後片付けの関数として呼んでしまう
beforeEach(() => {
  vi.mocked(prefetchCityleagueResultHint).mockReset();
});

afterEach(cleanup);

function setup(links: string) {
  const { container, unmount } = render(
    <div>
      <CityleagueResultHintPrefetcher />
      <div dangerouslySetInnerHTML={{ __html: links }} />
    </div>,
  );

  return { container, unmount };
}

const press = (target: Element, button = 0) =>
  target.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button }));

describe("CityleagueResultHintPrefetcher", () => {
  it("個別ページへのリンクに触れた時点で、その大会の手がかりを取りに行く", () => {
    const { container } = setup(
      '<a href="/cityleague_results/953192"><span id="inner">この大会の結果を見る</span></a>',
    );

    // リンクの中の要素に触れても拾う
    press(container.querySelector("#inner")!);

    expect(prefetchCityleagueResultHint).toHaveBeenCalledExactlyOnceWith(953192);
  });

  it("キーボードで開くときは、Enter で取りに行く", () => {
    const { container } = setup('<a href="/cityleague_results/953192">結果</a>');
    const link = container.querySelector("a")!;

    link.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Tab" }));
    expect(prefetchCityleagueResultHint).not.toHaveBeenCalled();

    link.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
    expect(prefetchCityleagueResultHint).toHaveBeenCalledExactlyOnceWith(953192);
  });

  it("個別ページでないリンク・別のサイト・新しいタブで開くリンク・主ボタン以外では取らない", () => {
    const { container } = setup(
      [
        '<a id="date" href="/cityleague_results/dates/2026-12-20">開催日</a>',
        '<a id="other" href="https://example.com/cityleague_results/953192">別のサイト</a>',
        '<a id="blank" href="/cityleague_results/953192" target="_blank">新しいタブ</a>',
        '<a id="event" href="/cityleague_results/953192">結果</a>',
        '<button id="button">リンクでない</button>',
      ].join(""),
    );

    press(container.querySelector("#date")!);
    press(container.querySelector("#other")!);
    press(container.querySelector("#blank")!);
    press(container.querySelector("#button")!);
    // 中クリック(新しいタブで開く)・右クリック
    press(container.querySelector("#event")!, 1);
    press(container.querySelector("#event")!, 2);

    expect(prefetchCityleagueResultHint).not.toHaveBeenCalled();
  });

  it("いま開いているページ自身へのリンクでは取らない(骨格は出ない)", () => {
    window.history.replaceState(null, "", "/cityleague_results/953192");
    const { container } = setup('<a href="/cityleague_results/953192">このページ</a>');

    press(container.querySelector("a")!);

    expect(prefetchCityleagueResultHint).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "/");
  });

  it("外したあとは拾わない", () => {
    const { container, unmount } = setup('<a href="/cityleague_results/953192">結果</a>');
    const link = container.querySelector("a")!;
    document.body.appendChild(link);
    unmount();

    press(link);

    expect(prefetchCityleagueResultHint).not.toHaveBeenCalled();
    link.remove();
  });
});
