// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import DeckUsageStatPanel from "@app/components/organisms/Deck/DeckUsageStatPanel";

import { DeckUsageItemType } from "@app/types/deck_usage_stat";

const stat = (extra: Partial<DeckUsageItemType> = {}): DeckUsageItemType => ({
  deck_id: "d1",
  name: "デッキ",
  count: 20,
  usage_rate: 1,
  wins: 11,
  losses: 9,
  win_rate: 0.55,
  game_count: 20,
  go_first_count: 12,
  go_second_count: 8,
  go_first_rate: 0.6,
  go_first_wins: 7,
  go_first_win_rate: 7 / 12,
  go_second_wins: 4,
  go_second_win_rate: 0.5,
  pokemon_sprites: [],
  ...extra,
});

// 枠の見出し(対戦・勝ち・負け)の隣にある数字
const tileValue = (label: string) =>
  screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

afterEach(cleanup);

describe("DeckUsageStatPanel", () => {
  it("勝率リングの右に、対戦・勝ち・負けの数を枠で並べる", () => {
    render(<DeckUsageStatPanel stat={stat()} />);

    const tiles = screen.getByLabelText("20戦 11勝 9敗");
    expect(within(tiles).getAllByRole("term").map((term) => term.textContent)).toEqual([
      "対戦",
      "勝ち",
      "負け",
    ]);
    expect(tileValue("対戦")).toBe("20");
    expect(tileValue("勝ち")).toBe("11");
    expect(tileValue("負け")).toBe("9");
    expect(screen.getByText("55%")).toBeTruthy();
  });

  it("全勝のデッキでも、負けの枠を 0 で出す", () => {
    render(
      <DeckUsageStatPanel
        stat={stat({ count: 3, wins: 3, losses: 0, win_rate: 1, game_count: 3 })}
      />,
    );

    expect(tileValue("負け")).toBe("0");
  });

  it("骨格では、数字を読み上げにも見える形にも出さない", () => {
    render(<DeckUsageStatPanel stat={stat()} skeleton />);

    expect(screen.queryByLabelText("20戦 11勝 9敗")).toBeNull();
    // 枠の見出しはそのまま出し、数字だけを見えない形で敷く
    expect(screen.getByText("勝ち", { selector: "dt" })).toBeTruthy();
    const value = screen.getByText("11");
    expect(value.closest(".invisible, [inert]")).toBeTruthy();
  });

  it("対戦記録の無いデッキでは、枠を出さず案内を出す", () => {
    render(<DeckUsageStatPanel stat={null} />);

    expect(screen.getByText("まだ対戦記録がありません")).toBeTruthy();
    expect(screen.queryByText("勝ち")).toBeNull();
  });
});
