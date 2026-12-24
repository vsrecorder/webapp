// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import UserProfileCard from "@app/components/organisms/User/UserProfileCard";

import { UserType } from "@app/types/user";
import { UserPlayerType } from "@app/types/user_player";
import { UserStatType } from "@app/types/user_stat";
import { refreshStats } from "@app/utils/statsClient";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

// jsdom は ResizeObserver を持たない
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

/*
 * ホームのユーザ情報パネル。別の画面で名前・連携を変えたあと・記録を変えたあとに、ホームが
 * サーバで描き直されても、受け取った値を useState の初期値に使うだけだと前の内容が残る。
 */

const YEAR_MONTH = "2026-12";
const user = (name: string) => ({ id: "u1", name, image_url: "" }) as unknown as UserType;
const stat = (totalMatches: number) =>
  ({
    total_records: 3,
    total_matches: totalMatches,
    wins: totalMatches - 2,
    losses: 2,
    draws: 0,
    win_rate: 0.5,
  }) as unknown as UserStatType;
const player = { player_id: "1234567890123456" } as unknown as UserPlayerType;

function props(overrides: Partial<Parameters<typeof UserProfileCard>[0]> = {}) {
  return {
    user: user("前の名前"),
    initialStat: stat(7),
    initialYearMonth: YEAR_MONTH,
    initialUserPlayer: null,
    initialPartnerDeck: null,
    initialExcludeDefaultMatches: false,
    initialStatsVisible: true,
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("UserProfileCard: サーバの描き直しへの追随", () => {
  it("描き直しで名前が変わったら、新しい名前を出す", () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00+09:00"), toFake: ["Date"] });
    vi.stubGlobal("fetch", vi.fn());
    const view = render(<UserProfileCard {...props()} />);
    expect(screen.getByText("前の名前")).toBeTruthy();

    view.rerender(<UserProfileCard {...props({ user: user("新しい名前") })} />);

    expect(screen.getByText("新しい名前")).toBeTruthy();
    expect(screen.queryByText("前の名前")).toBeNull();
  });

  it("描き直しで連携済みになったら、連携済みの表示に変える", () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00+09:00"), toFake: ["Date"] });
    vi.stubGlobal("fetch", vi.fn());
    const view = render(<UserProfileCard {...props()} />);
    expect(screen.getByText("プレイヤーズクラブと連携する")).toBeTruthy();

    view.rerender(<UserProfileCard {...props({ initialUserPlayer: player })} />);

    expect(screen.getByText("プレイヤーズクラブ連携済み")).toBeTruthy();
    expect(screen.queryByText("プレイヤーズクラブと連携する")).toBeNull();
  });
});

describe("UserProfileCard: 集計に入る記録の変更への追随", () => {
  it("記録を変えたら当月の戦績を取り直す(サーバが渡した値のままにしない)", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00+09:00"), toFake: ["Date"] });
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(
      async () => ({ ok: true, json: async () => stat(6) }) as Response,
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<UserProfileCard {...props()} />);

    // サーバが渡した値があるので、最初は取りに行かない(数字は数え上げて出る)
    await waitFor(() => expect(screen.getByText("7")).toBeTruthy());
    expect(fetchMock).not.toHaveBeenCalled();

    act(() => refreshStats());

    await waitFor(() => expect(screen.getByText("6")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("/api/users/u1/stat?");
  });
});
