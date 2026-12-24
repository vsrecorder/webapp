import { afterEach, describe, expect, it, vi } from "vitest";

import { todayJSTDateString } from "@app/utils/date";

const fetchUpstream = vi.fn();
vi.mock("@app/utils/upstream", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/upstream")>()),
  fetchUpstream: (...args: unknown[]) => fetchUpstream(...args),
}));
vi.mock("@app/utils/upstreamToken", () => ({ signUpstreamToken: () => "token" }));

const { getRecordSkeletonHint } = await import("@app/utils/recordSkeletonServer");

const respond = (record: unknown, summary: unknown, nextTries: unknown = { next_tries: [] }) =>
  fetchUpstream.mockImplementation(async (url: string) => {
    const body = url.includes("/matches/summary")
      ? summary
      : url.includes("/matches/next_tries")
        ? nextTries
        : record;
    if (body instanceof Error) throw body;
    return body;
  });

afterEach(() => {
  fetchUpstream.mockReset();
});

describe("getRecordSkeletonHint", () => {
  it("使用デッキの有無と対戦の件数を返す", async () => {
    respond({ user_id: "u1", deck_id: "" }, { summaries: [{ record_id: "r1", total: 5 }] });
    expect(await getRecordSkeletonHint("u1", "r1")).toMatchObject({ hasDeck: false, matchCount: 5 });

    respond({ user_id: "u1", deck_id: "d1" }, { summaries: [{ record_id: "r1", total: 0 }] });
    expect(await getRecordSkeletonHint("u1", "r1")).toMatchObject({ hasDeck: true, matchCount: 0 });
  });

  it("集計対象外・イベントの種別・タグも返す", async () => {
    const tags = [{ id: "t1", name: "調整中" }];
    respond(
      { user_id: "u1", deck_id: "", ignore_stats_flg: true, official_event_id: 7, tags },
      { summaries: [] },
    );
    expect(await getRecordSkeletonHint("u1", "r1")).toMatchObject({
      ignoreStats: true,
      eventKind: "official",
      tags,
    });
  });

  it("件数だけ取れなければ、使用デッキの有無だけを返す", async () => {
    respond({ user_id: "u1", deck_id: "d1" }, new Error("timeout"));
    expect(await getRecordSkeletonHint("u1", "r1")).toMatchObject({
      hasDeck: true,
      matchCount: undefined,
    });
  });

  it("記録が取れない・他人の記録なら、手がかり無し(例外も投げない)", async () => {
    const summary = { summaries: [{ record_id: "r1", total: 5 }] };
    respond(new Error("not found"), summary);
    expect(await getRecordSkeletonHint("u1", "r1")).toEqual({});

    respond({ user_id: "u2", deck_id: "d1" }, summary);
    expect(await getRecordSkeletonHint("u1", "r1")).toEqual({});
  });

  // 取り終えるまで最初の表示が待つので、上限を付けずに待たない
  it("どちらの取得にも時間切れを付ける", async () => {
    respond({ user_id: "u1", deck_id: "" }, { summaries: [] });
    await getRecordSkeletonHint("u1", "r1");

    expect(fetchUpstream).toHaveBeenCalledTimes(2);
    for (const [, init] of fetchUpstream.mock.calls) {
      expect((init as RequestInit).signal).toBeInstanceOf(AbortSignal);
    }
  });

  const today = `${todayJSTDateString()}T00:00:00Z`;
  const nextTry = {
    match_id: "m1",
    record_id: "r0",
    deck_id: "d1",
    event_date: "2026-12-20",
    text: "ベンチを1枠あけておく",
  };
  const requested = () => fetchUpstream.mock.calls.map(([url]) => String(url));

  it("使用デッキがあり開催日が今日以降なら、前回の「次に試すこと」も返す", async () => {
    respond(
      { user_id: "u1", deck_id: "d1", event_date: today },
      { summaries: [] },
      { next_tries: [nextTry] },
    );
    const hint = await getRecordSkeletonHint("u1", "r1");
    expect(hint.nextTries).toMatchObject([nextTry]);
    // ブラウザが取るもの(NextTryNotes)と同じ条件で取る
    expect(requested().at(-1)).toContain(
      "/matches/next_tries?deck_id=d1&exclude_record_id=r1&limit=3",
    );
    // 全部あわせて上限まで(続けて取るものに新しい時間切れを付けると、待ちが倍になる)
    const signals = fetchUpstream.mock.calls.map(([, init]) => (init as RequestInit).signal);
    expect(new Set(signals).size).toBe(1);
  });

  it("過去の記録・使用デッキの無い記録では取らず、「無い」と返す", async () => {
    respond({ user_id: "u1", deck_id: "d1", event_date: "2026-01-01T00:00:00Z" }, {});
    expect((await getRecordSkeletonHint("u1", "r1")).nextTries).toEqual([]);
    respond({ user_id: "u1", deck_id: "", event_date: today }, {});
    expect((await getRecordSkeletonHint("u1", "r1")).nextTries).toEqual([]);
    expect(requested().some((url) => url.includes("next_tries"))).toBe(false);
  });

  it("「次に試すこと」が取れなくても、ほかの手がかりは返す", async () => {
    respond({ user_id: "u1", deck_id: "d1", event_date: today }, {}, new Error("timeout"));
    const hint = await getRecordSkeletonHint("u1", "r1");
    expect(hint.hasDeck).toBe(true);
    expect(hint.nextTries).toBeUndefined();
  });
});
