// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { CityleagueResultType } from "@app/types/cityleague_result";
import {
  cityleagueResultEventIdOfPath,
  cityleagueResultSkeletonHint,
  HINT_WAIT_LIMIT_MS,
  mergeCityleagueResultHint,
  PAGE_GRACE_MS,
  pendingCityleagueResultHint,
  prefetchCityleagueResultHint,
  rememberCityleagueEvent,
  rememberCityleagueResult,
  rememberCityleagueResultHint,
} from "@app/utils/cityleagueResultSkeletonHint";

const event = {
  title: "シティリーグ2027 シーズン2",
  shop_name: "テストの店",
  dateText: "2026年11月22日(日)",
  league_title: "オープン",
  prefecture_name: "東京都",
  environment_title: "ハドウシーカー",
};

const entry = (rank: number, deck_code: string) => ({ rank, player_name: `選手${rank}`, deck_code });

const respond = (body: unknown, ok = true) =>
  vi.fn(async (url: string) => {
    void url;
    return { ok, json: async () => body } as Response;
  });

// 応答の then が流れ終わるのを待つ
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("cityleagueResultEventIdOfPath", () => {
  it("個別ページのパスだけを大会の ID にする", () => {
    expect(cityleagueResultEventIdOfPath("/cityleague_results/953192")).toBe(953192);
    expect(cityleagueResultEventIdOfPath("/cityleague_results")).toBeUndefined();
    expect(cityleagueResultEventIdOfPath("/cityleague_results/dates/2026-12-20")).toBeUndefined();
    expect(cityleagueResultEventIdOfPath("/cityleague_results/953192/skeleton_hint")).toBeUndefined();
    expect(cityleagueResultEventIdOfPath("/records/953192")).toBeUndefined();
  });
});

describe("サーバが作った手がかり", () => {
  it("リンク元が覚えようとするもの(9位以下は人数だけ)で上書きしない", () => {
    const results = [entry(1, "a"), entry(9, "b")];
    rememberCityleagueResultHint(101, { event, results, deckNames: { a: "名前A", b: "名前B" } });

    // 一覧のカードを押したとき
    rememberCityleagueResult(
      { ...event, date: new Date("2026-11-22T00:00:00+09:00") },
      {
        official_event_id: 101,
        results: [entry(1, "a")],
        unlisted: { count: 1, deck_code_count: 1 },
      } as unknown as CityleagueResultType,
    );
    // リンクの一覧を押したとき
    rememberCityleagueEvent(101, { ...event, shop_name: "一覧の店" });

    expect(cityleagueResultSkeletonHint(101)).toEqual({
      event,
      results,
      deckNames: { a: "名前A", b: "名前B" },
    });
  });
});

describe("結果がまだ載っていない大会の手がかり", () => {
  const upcoming = {
    id: 301,
    status: "scheduled",
    title: event.title,
    shop_name: event.shop_name,
    address: "東京都千代田区1-2-3",
    prefecture_name: event.prefecture_name,
    league_title: event.league_title,
    environment_title: event.environment_title,
    regulation_title: "スタンダード",
    standard_regulation_marks: "H・I・J",
    capacity: 64,
    dateParam: "2027-01-09",
    dateText: "2027年1月9日(土)",
    startTime: "10:00",
  } as const;

  it("開催情報の手がかりは、覚えていた入賞や呼び名を残さない", () => {
    expect(
      mergeCityleagueResultHint(
        { event, results: [entry(1, "a")], deckNames: { a: "名前A" } },
        { event, upcoming },
      ),
    ).toEqual({ event, upcoming });
  });

  it("結果の手がかりが届いたら、覚えていた「結果はまだ」を消す", () => {
    const merged = mergeCityleagueResultHint(
      { event, upcoming },
      { event, results: [entry(1, "a")], deckNames: { a: "名前A" } },
    );

    expect(merged).toEqual({ event, results: [entry(1, "a")], deckNames: { a: "名前A" } });
    expect("upcoming" in merged).toBe(false);
  });

  it("サーバから届いた開催情報を覚え、結果が載ったあとの手がかりで置き換わる", () => {
    rememberCityleagueResultHint(301, { event, upcoming });
    expect(cityleagueResultSkeletonHint(301)).toEqual({ event, upcoming });

    // リンクの一覧を押したとき(大会のことだけ覚える)は、開催情報を消さない
    rememberCityleagueEvent(301, event);
    expect(cityleagueResultSkeletonHint(301).upcoming).toEqual(upcoming);

    rememberCityleagueResultHint(301, {
      event,
      results: [entry(1, "a")],
      deckNames: { a: "名前A" },
    });
    expect(cityleagueResultSkeletonHint(301)).toEqual({
      event,
      results: [entry(1, "a")],
      deckNames: { a: "名前A" },
    });
  });

  it("開催情報の手がかりは「揃った」ことにしない(次に押したときに取り直す。結果が載っているかもしれない)", async () => {
    vi.stubGlobal("fetch", respond({ hint: { event, upcoming } }));

    prefetchCityleagueResultHint(302);
    await settle();
    expect(cityleagueResultSkeletonHint(302).upcoming).toEqual(upcoming);

    prefetchCityleagueResultHint(302);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("prefetchCityleagueResultHint", () => {
  it("手がかりを取りに行き、届いたら覚える", async () => {
    const hint = { event, results: [entry(1, "a")], deckNames: { a: "名前A" } };
    const fetchMock = respond({ hint });
    vi.stubGlobal("fetch", fetchMock);

    prefetchCityleagueResultHint(201);
    expect(fetchMock.mock.calls[0][0]).toBe("/cityleague_results/201/skeleton_hint");
    // 届くまでは何も覚えていない(骨格はリンク元が覚えたことで出る)
    expect(cityleagueResultSkeletonHint(201)).toEqual({});

    await settle();
    expect(cityleagueResultSkeletonHint(201)).toEqual(hint);
  });

  it("押し直しのたびには取り直さない。しばらく経てば取り直す", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const fetchMock = respond({
      hint: { event, results: [entry(1, "a")], deckNames: { a: "名前A" } },
    });
    vi.stubGlobal("fetch", fetchMock);

    prefetchCityleagueResultHint(202);
    prefetchCityleagueResultHint(202);
    await settle();
    prefetchCityleagueResultHint(202);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 61_000);
    prefetchCityleagueResultHint(202);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("作れなかった・断られた・失敗したときは何も覚えず、次に触れたときに取り直す", async () => {
    for (const fetchMock of [
      respond({ hint: null }),
      respond({}, false),
      vi.fn(async () => {
        throw new Error("offline");
      }),
    ]) {
      vi.stubGlobal("fetch", fetchMock);

      prefetchCityleagueResultHint(203);
      await settle();
      expect(cityleagueResultSkeletonHint(203)).toEqual({});

      prefetchCityleagueResultHint(203);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      await settle();
    }
  });
});

// 応答を、こちらの好きな時点で返す
function deferredFetch() {
  let arrive: (body: unknown) => void = () => {};
  const fetchMock = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        arrive = (body) => resolve({ ok: true, json: async () => body } as Response);
      }),
  );

  return { fetchMock, arrive: (body: unknown) => arrive(body) };
}

describe("pendingCityleagueResultHint(骨格が出るのを待つ相手)", () => {
  it("取りに行っている最中に待ち始めると、届いたあと本体を待つ時間が過ぎるまで待つ", async () => {
    vi.useFakeTimers();
    const { fetchMock, arrive } = deferredFetch();
    vi.stubGlobal("fetch", fetchMock);

    expect(pendingCityleagueResultHint(211)).toBeUndefined();

    prefetchCityleagueResultHint(211);
    const pending = pendingCityleagueResultHint(211);
    expect(pending).toBeInstanceOf(Promise);
    // 描画のたびに同じものを返す(use に渡すので、作り直さない)
    expect(pendingCityleagueResultHint(211)).toBe(pending);
    let released = false;
    void pending?.then(() => {
      released = true;
    });

    arrive({ hint: { event, results: [entry(1, "a")], deckNames: { a: "名前A" } } });
    await vi.advanceTimersByTimeAsync(PAGE_GRACE_MS - 1);

    // 手がかりは届いて覚えたが、まだ骨格は出さない(このあいだに本体が届けば、実体がそのまま出る)
    expect(cityleagueResultSkeletonHint(211).results).toEqual([entry(1, "a")]);
    expect(released).toBe(false);
    expect(pendingCityleagueResultHint(211)).toBe(pending);

    await vi.advanceTimersByTimeAsync(1);
    expect(released).toBe(true);
    expect(pendingCityleagueResultHint(211)).toBeUndefined();
  });

  it("押した時点でもう届いていれば、待たない(速い回線では骨格がすぐ出る)", async () => {
    const { fetchMock, arrive } = deferredFetch();
    vi.stubGlobal("fetch", fetchMock);

    // 押し下げで取りに行き、離す前に届いた
    prefetchCityleagueResultHint(216);
    arrive({ hint: { event, results: [entry(1, "a")], deckNames: { a: "名前A" } } });
    await settle();

    expect(pendingCityleagueResultHint(216)).toBeUndefined();
  });

  it("届かなくても、上限で待ちが解ける", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", deferredFetch().fetchMock);

    prefetchCityleagueResultHint(212);
    const pending = pendingCityleagueResultHint(212);
    let released = false;
    void pending?.then(() => {
      released = true;
    });

    await vi.advanceTimersByTimeAsync(HINT_WAIT_LIMIT_MS - 1);
    expect(released).toBe(false);

    // 上限で解けたときは、本体を待つ時間は足さない
    await vi.advanceTimersByTimeAsync(1);
    expect(released).toBe(true);
    expect(pendingCityleagueResultHint(212)).toBeUndefined();
    expect(cityleagueResultSkeletonHint(212)).toEqual({});
  });

  it("作れなかった・失敗したときも、待ちは解ける", async () => {
    for (const fetchMock of [
      respond({ hint: null }),
      vi.fn(async () => {
        throw new Error("offline");
      }),
    ]) {
      vi.useFakeTimers();
      vi.stubGlobal("fetch", fetchMock);

      prefetchCityleagueResultHint(213);
      const pending = pendingCityleagueResultHint(213);
      expect(pending).toBeInstanceOf(Promise);
      await vi.advanceTimersByTimeAsync(PAGE_GRACE_MS);
      await pending;

      expect(pendingCityleagueResultHint(213)).toBeUndefined();
      vi.useRealTimers();
    }
  });

  it("呼び名の揃った手がかりをもう覚えている大会では、取りに行っている最中でも待たない", () => {
    vi.stubGlobal("fetch", deferredFetch().fetchMock);

    prefetchCityleagueResultHint(214);
    // URL から直接開いたときに layout が渡したもの。呼び名の無いデッキは空文字で載っている
    rememberCityleagueResultHint(214, {
      event,
      results: [entry(1, "a"), entry(2, "b"), entry(3, "")],
      deckNames: { a: "名前A", b: "" },
    });

    expect(pendingCityleagueResultHint(214)).toBeUndefined();
  });

  it("呼び名の欠けた手がかりしか覚えていない大会では待つ", () => {
    vi.stubGlobal("fetch", deferredFetch().fetchMock);

    // カード内訳が上限に間に合わず、b の呼び名が決まらないまま届いたもの
    rememberCityleagueResultHint(215, {
      event,
      results: [entry(1, "a"), entry(2, "b")],
      deckNames: { a: "名前A" },
    });
    prefetchCityleagueResultHint(215);

    expect(pendingCityleagueResultHint(215)).toBeInstanceOf(Promise);
  });
});

describe("呼び名の欠けた手がかり(カード内訳が上限に間に合わなかった)", () => {
  it("覚えはするが、次に押したときに取り直し、揃ったら取り直さない", async () => {
    const partial = { event, results: [entry(1, "a"), entry(2, "b")], deckNames: { a: "名前A" } };
    const full = { ...partial, deckNames: { a: "名前A", b: "名前B" } };

    const first = respond({ hint: partial });
    vi.stubGlobal("fetch", first);
    prefetchCityleagueResultHint(231);
    await settle();
    expect(cityleagueResultSkeletonHint(231)).toEqual(partial);

    // 2回目(サーバのキャッシュに内訳が載ったあと)は揃って届く
    const second = respond({ hint: full });
    vi.stubGlobal("fetch", second);
    prefetchCityleagueResultHint(231);
    expect(second).toHaveBeenCalledTimes(1);
    const waiting = pendingCityleagueResultHint(231);
    expect(waiting).toBeInstanceOf(Promise);
    await waiting;
    expect(cityleagueResultSkeletonHint(231)).toEqual(full);

    prefetchCityleagueResultHint(231);
    expect(second).toHaveBeenCalledTimes(1);
    expect(pendingCityleagueResultHint(231)).toBeUndefined();
  });

  it("揃ったものを、あとから届いた欠けたもので上書きしない", () => {
    const full = { event, results: [entry(1, "a")], deckNames: { a: "名前A" } };
    rememberCityleagueResultHint(232, full);

    rememberCityleagueResultHint(232, { event, results: [entry(1, "a")], deckNames: {} });

    expect(cityleagueResultSkeletonHint(232)).toEqual(full);
  });
});

describe("見込みの呼び出し(リンクに指が触れただけ)", () => {
  it("続けては絞る。クリックでは絞られていても取りに行く", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const fetchMock = respond({ hint: null });
    vi.stubGlobal("fetch", fetchMock);

    // スクロールのたびに別の大会のリンクに触れる
    for (const id of [221, 222, 223, 224, 225, 226]) {
      prefetchCityleagueResultHint(id, { speculative: true });
    }
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(
      [221, 222, 223, 224].map((id) => `/cityleague_results/${id}/skeleton_hint`),
    );

    // 絞られた大会は、取りに行ったことになっていない。クリックで取りに行き、骨格はそれを待つ
    expect(pendingCityleagueResultHint(226)).toBeUndefined();
    prefetchCityleagueResultHint(226);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(pendingCityleagueResultHint(226)).toBeInstanceOf(Promise);

    // しばらく経てば、見込みでもまた取りに行く
    vi.setSystemTime(Date.now() + 8_000);
    prefetchCityleagueResultHint(225, { speculative: true });
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });
});
