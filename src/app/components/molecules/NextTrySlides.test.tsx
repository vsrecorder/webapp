// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));

import { sendGAEvent } from "@next/third-parties/google";

import NextTrySlides from "@app/components/molecules/NextTrySlides";

import { MatchNextTryType } from "@app/types/match_next_try";

function item(n: number, opponent: string): MatchNextTryType {
  return {
    match_id: `m${n}`,
    record_id: `r${n}`,
    deck_id: "d1",
    event_date: `2026-12-${String(20 - n).padStart(2, "0")}`,
    opponents_deck_info: opponent,
    victory_flg: false,
    draw_flg: false,
    pokemon_sprites: [],
    text: `次に試すこと${n}`,
  };
}

// jsdom はレイアウトを持たないので、横に送った位置と幅を自分で与える
function scrollRowTo(row: HTMLElement, index: number, width = 300) {
  Object.defineProperty(row, "clientWidth", { configurable: true, value: width });
  Object.defineProperty(row, "scrollLeft", { configurable: true, value: index * width });
  fireEvent.scroll(row);
}

describe("NextTrySlides", () => {
  afterEach(() => {
    cleanup();
    vi.mocked(sendGAEvent).mockClear();
  });

  it("1件なら点を出さない", () => {
    render(<NextTrySlides items={[item(1, "サーナイトex")]} />);

    expect(screen.getByText("次に試すこと1")).toBeTruthy();
    expect(screen.getByText("・ 12/19 vs サーナイトex")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("複数なら全件を横に並べ、件数ぶんの点を出す(最初は1件目)", () => {
    render(<NextTrySlides items={[item(1, "サーナイトex"), item(2, "ドラパルトex"), item(3, "")]} />);

    expect(screen.getByText("次に試すこと1")).toBeTruthy();
    expect(screen.getByText("次に試すこと2")).toBeTruthy();
    expect(screen.getByText("次に試すこと3")).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(3);
    expect(screen.getByLabelText("1件目を表示").getAttribute("aria-current")).toBe("true");
  });

  it("スライドすると点が移り、2件目以降を見たことを1回だけ数える", () => {
    const { container } = render(
      <NextTrySlides items={[item(1, "サーナイトex"), item(2, "ドラパルトex"), item(3, "")]} />,
    );
    const row = container.querySelector('[aria-roledescription="カルーセル"]') as HTMLElement;

    scrollRowTo(row, 1);
    expect(screen.getByLabelText("2件目を表示").getAttribute("aria-current")).toBe("true");
    expect(screen.getByLabelText("1件目を表示").getAttribute("aria-current")).toBeNull();

    scrollRowTo(row, 2);
    expect(screen.getByLabelText("3件目を表示").getAttribute("aria-current")).toBe("true");

    expect(sendGAEvent).toHaveBeenCalledTimes(1);
    expect(sendGAEvent).toHaveBeenCalledWith("event", "next_try_notes_swipe", {
      place: "recording_now",
      count: 3,
    });
  });

  it("点を押すとその件まで送る", () => {
    const { container } = render(<NextTrySlides items={[item(1, "a"), item(2, "b")]} />);
    const row = container.querySelector('[aria-roledescription="カルーセル"]') as HTMLElement;
    Object.defineProperty(row, "clientWidth", { configurable: true, value: 300 });
    const scrollTo = vi.fn();
    row.scrollTo = scrollTo as unknown as typeof row.scrollTo;

    fireEvent.click(screen.getByLabelText("2件目を表示"));

    expect(scrollTo).toHaveBeenCalledWith({ left: 300, behavior: "smooth" });
  });
});
