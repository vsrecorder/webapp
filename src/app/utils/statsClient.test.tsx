// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import useSWR, { SWRConfig } from "swr";
import { afterEach, describe, expect, it } from "vitest";

import { refreshStats, useStatsRevision } from "@app/utils/statsClient";

/*
 * 記録情報モーダルで集計に入る記録を変えた・消したあと、下に出ている戦績が取り直されること。
 *
 * 本番と同じく SWR の既定のキャッシュを使う(refreshStats は部品の外から既定のキャッシュを取り直す)。
 */

afterEach(() => {
  cleanup();
});

describe("useStatsRevision", () => {
  it("refreshStats のたびに番号が進み、表示中の部品が描き直される", () => {
    const { result } = renderHook(() => useStatsRevision());
    const first = result.current;

    act(() => refreshStats());
    expect(result.current).toBe(first + 1);

    act(() => refreshStats());
    expect(result.current).toBe(first + 2);
  });

  it("あとから現れた部品は、その時点の番号から始まる(現れただけでは取り直さない)", () => {
    act(() => refreshStats());
    const first = renderHook(() => useStatsRevision());
    const second = renderHook(() => useStatsRevision());

    expect(second.result.current).toBe(first.result.current);
  });
});

describe("refreshStats が取り直す SWR のキー", () => {
  // キーごとに取得回数を数え、取るたびに数字が進む値を返す
  function Probe({ swrKey, counts }: { swrKey: string; counts: Record<string, number> }) {
    const { data } = useSWR(swrKey, async (key: string) => {
      counts[key] = (counts[key] ?? 0) + 1;

      return counts[key];
    });

    return <span data-testid={swrKey}>{data ?? "-"}</span>;
  }

  const STATS_KEYS = [
    "/api/users/u1/deck-usage?deck_id=d1",
    "/api/users/u1/deck-code-usage?deck_id=d1",
    "/api/users/u1/calendar",
  ];
  // 集計ではないもの。記録を変えるたびに取り直す必要はない
  const OTHER_KEYS = ["/api/users/u1/my_gyms", "/api/decks/all", "/api/users/u1/calendar-memo"];

  it("デッキ別・バージョン別の戦績とカレンダーだけを取り直す", async () => {
    const counts: Record<string, number> = {};
    render(
      <SWRConfig value={{ dedupingInterval: 0, revalidateOnFocus: false }}>
        {[...STATS_KEYS, ...OTHER_KEYS].map((key) => (
          <Probe key={key} swrKey={key} counts={counts} />
        ))}
      </SWRConfig>,
    );

    for (const key of [...STATS_KEYS, ...OTHER_KEYS]) {
      await waitFor(() => expect(screen.getByTestId(key).textContent).toBe("1"));
    }

    act(() => refreshStats());

    for (const key of STATS_KEYS) {
      await waitFor(() => expect(screen.getByTestId(key).textContent).toBe("2"));
    }
    for (const key of OTHER_KEYS) {
      expect(counts[key]).toBe(1);
    }
  });
});
