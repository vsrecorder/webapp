// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import DeckKizunaPanel from "@app/components/organisms/Deck/DeckKizunaPanel";

import { KizunaDeckType } from "@app/types/kizuna";
import { kizunaMetricLabel } from "@app/utils/kizuna";

const KEYS = ["loyalty", "devotion", "care", "days", "trust", "talk"];

const kizuna = {
  deck_id: "d1",
  level: 47,
  metrics: KEYS.map((key, index) => ({ key, value: (index + 1) / 10, points: index + 3 })),
} as unknown as KizunaDeckType;

const radar = () => screen.getByTestId("kizuna-breakdown-radar");
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

afterEach(cleanup);

describe("DeckKizunaPanel の内訳の切り替え", () => {
  it("開いたときはレーダー表示で、棒グラフは置かない", () => {
    render(<DeckKizunaPanel kizuna={kizuna} />);

    expect(radar().className).not.toContain("invisible");
    expect(radar().hasAttribute("inert")).toBe(false);
    expect(screen.queryByTestId("kizuna-breakdown-bar")).toBeNull();
  });

  // カードの高さはレーダー表示で決まる。棒グラフのあいだに外すと、カードが縮んで下が動く
  it("棒グラフに切り替えても、レーダー表示は見えない形で置いたままにする", () => {
    render(<DeckKizunaPanel kizuna={kizuna} />);

    press("内訳をバーで表示");

    expect(radar().className).toContain("invisible");
    expect(radar().hasAttribute("inert")).toBe(true);
    expect(radar().getAttribute("aria-hidden")).toBe("true");
    // 同じ枠(grid の同じマス)に重ねる
    const bar = screen.getByTestId("kizuna-breakdown-bar");
    expect(bar.parentElement).toBe(radar().parentElement);
    expect(bar.className).toContain("row-start-1");
    expect(radar().className).toContain("row-start-1");
  });

  it("棒グラフには、6指標の名前と獲得点を出す", () => {
    render(<DeckKizunaPanel kizuna={kizuna} />);
    press("内訳をバーで表示");

    const bar = within(screen.getByTestId("kizuna-breakdown-bar"));
    for (const [index, key] of KEYS.entries()) {
      const label = bar.getByText(kizunaMetricLabel(key));
      expect(label.parentElement?.textContent).toContain(String(index + 3));
    }
  });

  it("レーダーに戻すと、棒グラフを外してレーダー表示を見せる", () => {
    render(<DeckKizunaPanel kizuna={kizuna} />);
    press("内訳をバーで表示");
    press("内訳をレーダーチャートで表示");

    expect(radar().className).not.toContain("invisible");
    expect(screen.queryByTestId("kizuna-breakdown-bar")).toBeNull();
  });
});
