// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import EnvironmentBadgeGallery from "@app/components/organisms/Badge/EnvironmentBadgeGallery";

const badges = Array.from({ length: 33 }, (_, i) => ({
  environment_id: `env-${i}`,
  title: `環境${i}`,
  achieved: false,
  achieved_at: null,
}));

const scrollBy = vi.fn();

beforeEach(() => {
  scrollBy.mockClear();
  vi.stubGlobal("scrollBy", scrollBy);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("EnvironmentBadgeGallery の「閉じる」", () => {
  it("閉じたとき、ボタンが上へ動いたぶんだけページも送る(開くときは送らない)", () => {
    render(
      <EnvironmentBadgeGallery
        userId="u"
        initialBadges={{ badges } as unknown as Parameters<
          typeof EnvironmentBadgeGallery
        >[0]["initialBadges"]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /すべて表示/ }));
    expect(scrollBy).not.toHaveBeenCalled();

    // 一覧の数に応じてボタンの位置が決まるとみなす(3列・1行100px)
    const toggle = screen.getByRole("button", { name: "閉じる" });
    vi.spyOn(toggle, "getBoundingClientRect").mockImplementation(
      () =>
        ({
          top: (screen.getAllByRole("button", { name: /の詳細を見る/ }).length / 3) * 100 - 700,
        }) as DOMRect,
    );

    fireEvent.click(toggle);
    expect(scrollBy).toHaveBeenCalledWith({ top: -800, behavior: "instant" });
  });
});
