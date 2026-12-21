// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import MobileNavigation from "./MobileNavigation";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
}));

describe("MobileNavigation", () => {
  afterEach(cleanup);

  it("ナビの上のスワイプではページをスクロールさせず、2本指の拡大は残す", () => {
    render(<MobileNavigation />);

    const nav = screen.getByRole("navigation");
    expect(nav.classList).toContain("touch-pinch-zoom");
    expect(nav.className).not.toMatch(/touch-(pan-|auto|none|manipulation)/);

    // 縦にスクロールする箱を挟むと touch-action がそこで初期値に戻り、上の指定が効かなくなる
    for (const el of nav.querySelectorAll("*")) {
      expect(el.getAttribute("class") ?? "").not.toMatch(/overflow-([xy]-)?(auto|scroll)/);
    }
  });
});
