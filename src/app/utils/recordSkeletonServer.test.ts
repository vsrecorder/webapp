import { afterEach, describe, expect, it, vi } from "vitest";

const fetchUpstream = vi.fn();
vi.mock("@app/utils/upstream", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/upstream")>()),
  fetchUpstream: (...args: unknown[]) => fetchUpstream(...args),
}));
vi.mock("@app/utils/upstreamToken", () => ({ signUpstreamToken: () => "token" }));

const { getRecordSkeletonHint } = await import("@app/utils/recordSkeletonServer");

const respond = (record: unknown, summary: unknown) =>
  fetchUpstream.mockImplementation(async (url: string) => {
    const body = url.includes("/matches/summary") ? summary : record;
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
});
