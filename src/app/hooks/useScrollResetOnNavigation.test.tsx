// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useScrollResetOnNavigation } from "@app/hooks/useScrollResetOnNavigation";
import { hasReturnedHereSince } from "@app/utils/returnNavigation";

vi.mock("next/navigation", () => ({ usePathname: () => "/cityleague_results/p1" }));

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

/*
 * ページ内の戻るリンク(BackLink)で戻ったことを控える。ホーム画面に追加したアプリには
 * ブラウザの戻るボタンが無いので、大会結果などの一覧はこれも「戻ってきた」として扱う。
 */
describe("useScrollResetOnNavigation の戻るリンク", () => {
  function clickLink(attrs: Record<string, string>, init: MouseEventInit = {}) {
    const a = document.createElement("a");
    for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v);
    a.addEventListener("click", (e) => e.preventDefault());
    document.body.appendChild(a);
    a.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0, ...init }));
  }

  it("戻るリンクの行き先へ戻ったことを控え、普通のリンクや新しいタブでは控えない", () => {
    window.history.replaceState(null, "", "/cityleague_results");
    const before = Date.now() - 1;
    renderHook(() => useScrollResetOnNavigation());

    clickLink({ href: "/cityleague_results" });
    clickLink({ href: "/cityleague_results", "data-back-link": "" }, { metaKey: true });
    expect(hasReturnedHereSince(before)).toBe(false);

    clickLink({ href: "/cityleague_results", "data-back-link": "" });
    expect(hasReturnedHereSince(before)).toBe(true);
  });
});


/*
 * モーダルを画面の操作で閉じると、開くときに積んだ戻り先が「進む」側に残る。同じページのまま
 * そこへ入る・そこから出るのはページの移動ではないので、先頭へ戻さない。
 */
describe("useScrollResetOnNavigation の履歴移動", () => {
  const pop = (state: unknown) => window.dispatchEvent(new PopStateEvent("popstate", { state }));

  // jsdom の history には scrollRestoration が無く、無いとこのフックは履歴移動を見ない
  Object.defineProperty(window.history, "scrollRestoration", {
    configurable: true,
    writable: true,
    value: "auto",
  });

  it("同じページのまま、閉じたモーダルの戻り先へ「進む」で入る・「戻る」で出るときは、先頭へ戻さない", () => {
    window.history.replaceState(null, "", "/cityleague_results/p1?type=4");
    const before = Date.now() - 1;
    renderHook(() => useScrollResetOnNavigation());
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;

    // 「進む」: モーダル用の目印(vsrModalDepth)が付いた履歴に着地した
    pop({ vsrModalDepth: 1 });
    expect(scrollTo).not.toHaveBeenCalled();
    // ページの移動ではないので、「戻ってきた」とも控えない
    expect(hasReturnedHereSince(before)).toBe(false);

    // そこから「戻る」: 元の履歴(目印なし)に着地した
    pop(null);
    expect(scrollTo).not.toHaveBeenCalled();

    // そのあとの、同じページの中のふつうの履歴移動は先頭へ戻す
    pop(null);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it("別のページから戻ってきてモーダルの戻り先に着地したときは、これまでどおり先頭へ戻す", () => {
    // 記録のモーダルから詳細ページへ進み、戻ってきた(描画はまだ前のページのまま、URL は戻り先)
    window.history.replaceState(null, "", "/records");
    const before = Date.now() - 1;
    renderHook(() => useScrollResetOnNavigation());
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;

    pop({ vsrModalDepth: 1 });

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(hasReturnedHereSince(before)).toBe(true);
  });
});
