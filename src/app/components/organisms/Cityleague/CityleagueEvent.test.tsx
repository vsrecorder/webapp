// @vitest-environment jsdom
import type { ReactNode } from "react";

import { renderToString } from "react-dom/server";

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import CityleagueEvent from "@app/components/organisms/Cityleague/CityleagueEvent";

import { todayJSTDateString } from "@app/utils/date";

// カルーセル本体はここの関心事ではない。中身をそのまま描くだけの箱に置き換える
vi.mock("swiper/react", () => ({
  Swiper: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SwiperSlide: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("swiper/modules", () => ({ A11y: {}, Autoplay: {}, Pagination: {} }));
vi.mock("swiper/css", () => ({}));
vi.mock("swiper/css/navigation", () => ({}));
vi.mock("swiper/css/pagination", () => ({}));
vi.mock("swiper/css/scrollbar", () => ({}));
// 骨格が出ているかだけを見たいので、目印付きの箱に置き換える
vi.mock("@app/components/organisms/Cityleague/Skeleton/CityleagueEventSkeleton", () => ({
  default: () => <div data-testid="event-skeleton" />,
}));

const EMPTY_EVENTS = { count: 0, official_events: [] };

/* 公式イベント一覧の成否を制御する。結果(cityleague_results)は常に空で返す */
function stubFetch(responses: (typeof EMPTY_EVENTS | null)[]) {
  let call = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/api/official_events")) {
        const body = responses[Math.min(call, responses.length - 1)];
        call += 1;
        return body
          ? Response.json(body)
          : new Response('{"message":"error"}', { status: 500 });
      }
      return Response.json({ count: 0, event_results: [] });
    }),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("CityleagueEvent の取得失敗", () => {
  // 失敗しても「本日の開催はありません」にはならず、以前は枠ごと何も出なかった
  it("失敗を「本日の開催はありません」と区別して表示する", async () => {
    stubFetch([null]);
    render(<CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} />);

    await waitFor(() =>
      expect(screen.getByText("本日の開催情報を取得できませんでした")).toBeTruthy(),
    );
    expect(screen.queryByText("本日の開催はありません")).toBeNull();
  });

  it("開催が無いときは従来どおり空状態を出す", async () => {
    stubFetch([EMPTY_EVENTS]);
    render(<CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} />);

    await waitFor(() => expect(screen.getByText("本日の開催はありません")).toBeTruthy());
    expect(screen.queryByText("本日の開催情報を取得できませんでした")).toBeNull();
  });

  it("「再読み込み」で取り直せる", async () => {
    stubFetch([null, EMPTY_EVENTS]);
    render(<CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} />);

    await waitFor(() =>
      expect(screen.getByText("本日の開催情報を取得できませんでした")).toBeTruthy(),
    );

    fireEvent.click(screen.getByRole("button", { name: /再読み込み/ }));

    await waitFor(() => expect(screen.getByText("本日の開催はありません")).toBeTruthy());
  });
});

describe("CityleagueEvent の想定外の応答", () => {
  it("200 で配列でない応答が返っても落ちない", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ message: "error" })),
    );
    render(<CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} />);

    await waitFor(() => expect(screen.getByText("本日の開催はありません")).toBeTruthy());
  });
});

describe("CityleagueEvent の日付指定(開催期間外の先出しプレビュー)", () => {
  // date を渡すと「今日」ではなくその日付で問い合わせる。開催期間外に次シーズン初日を
  // 先出し表示するときに使う
  it("渡した日付で公式イベントを取得する", async () => {
    const requestedUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        requestedUrls.push(url);
        if (url.includes("/api/official_events")) return Response.json(EMPTY_EVENTS);
        return Response.json({ count: 0, event_results: [] });
      }),
    );

    render(
      <CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} date="2026-09-26" />,
    );

    await waitFor(() => expect(screen.getByText("この日の開催はありません")).toBeTruthy());
    expect(requestedUrls.some((url) => url.includes("date=2026-09-26"))).toBe(true);
  });

  // 「本日」の文言のままだと、数日先のプレビューなのに今日の話に見えてしまう
  it("取得失敗の文言が「本日」ではなく「この日」になる", async () => {
    stubFetch([null]);
    render(
      <CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} date="2026-09-26" />,
    );

    await waitFor(() =>
      expect(screen.getByText("この日の開催情報を取得できませんでした")).toBeTruthy(),
    );
    expect(screen.queryByText("本日の開催情報を取得できませんでした")).toBeNull();
  });
});

describe("CityleagueEvent の最初の描画", () => {
  /*
   * サーバ描画(とハイドレーション直後)は effect が走る前の状態で描かれる。
   * 取得中フラグが false で始まっていた頃は、ここがスライド0枚の空の Swiper になり、
   * ホームをリロードするとパネルが一度潰れてから骨格・実体の順に伸びて揺れていた。
   */
  it("取得を始める前の描画から骨格を出す", () => {
    const html = renderToString(
      <CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} />,
    );

    expect(html).toContain('data-testid="event-skeleton"');
  });
});

describe("CityleagueEvent の入賞デッキの種類", () => {
  // 結果発表のモーダルに種類を出すため、その日の入賞(8 位まで)をまとめて 1 回で引く
  it("結果が出ていれば、その日の入賞デッキの種類を BFF でまとめて引く", async () => {
    const requestedUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        requestedUrls.push(url);
        if (url.includes("/api/official_events")) {
          return Response.json({ count: 1, official_events: [{ id: 1, shop_name: "店", date: "2026-09-27T00:00:00+09:00" }] });
        }
        if (url.includes("/deck_archetypes")) return Response.json({ decks: {} });
        return Response.json({
          count: 1,
          event_results: [
            {
              official_event_id: 1,
              cityleague_schedule_id: "2027s1",
              results: [
                { rank: 1, deck_code: "b-1" },
                { rank: 2, deck_code: "a-1" },
                { rank: 16, deck_code: "c-1" },
              ],
            },
          ],
        });
      }),
    );

    render(<CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} />);

    await waitFor(() =>
      expect(requestedUrls.filter((url) => url.includes("/deck_archetypes"))).toHaveLength(1),
    );
    const url = requestedUrls.find((u) => u.includes("/deck_archetypes"))!;
    // 一覧に出ない順位(ベスト 16)は引かない
    expect(decodeURIComponent(url)).toBe("/api/cityleague_results/deck_archetypes?codes=a-1,b-1");
  });

  /*
   * 描画のあとに積まれた useEffect を流し切る。確かめ直しのタイマーは結果を描いたあとの effect で
   * 登録され(止めるのも effect の後片付け)、React はそれを scheduler(Node では setImmediate)に積む。
   * 負荷で scheduler が途中で手を止めると、waitFor が描画を見つけて戻った時点でまだ流れておらず、
   * そのまま偽の時計を進めるとタイマーが無い(または残っている)状態で進んでしまう(CI でたまに落ちた)。
   * setImmediate を1つ待てば、先に積まれた scheduler の続きが順番どおり先に流れる。
   * act(async () => {}) だけでは scheduler に積まれた分は流れない。
   */
  const flushEffects = () => act(() => new Promise<void>((resolve) => setImmediate(resolve)));

  // 結果はバトラボの索引より 15〜35 分早く入る。分類が揃うまでは、結果がまだ無い会場と同じに見せる
  function stubAwaitingDay(isIndexed: () => boolean) {
    const event = (id: number, shop: string) => ({
      id,
      title: "シティリーグ",
      shop_name: shop,
      date: "2026-09-27T00:00:00+09:00",
      league_title: "オープン",
      prefecture_name: "東京都",
      environment_title: "環境",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/api/official_events")) {
          return Response.json({ count: 2, official_events: [event(1, "店A"), event(2, "店B")] });
        }
        // サーバの判定(1 枚)。判定した日は今の時刻から決まる(日付をまたぐと進む)
        if (url.includes("/recent_deck_archetypes")) {
          return Response.json({
            today: todayJSTDateString(),
            checked: [1, 2],
            awaiting: isIndexed() ? [] : [1],
            decks: isIndexed()
              ? { "a-1": { deckCode: "a-1", archetypeName: "x", variantName: null, label: "x", sprites: [] } }
              : {},
          });
        }
        if (url.includes("/deck_archetypes")) return Response.json({ decks: {} });
        const date = "2026-10-17T00:00:00+09:00";
        return Response.json({
          count: 2,
          event_results: [
            { official_event_id: 1, date, cityleague_schedule_id: "2027s1", results: [{ rank: 1, deck_code: "a-1" }] },
            { official_event_id: 2, date, cityleague_schedule_id: "2026s4", results: [{ rank: 1, deck_code: "b-1" }] },
          ],
        });
      }),
    );
  }

  it("デッキ分類がまだ揃わない大会は、結果が出ていない扱いにする", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-17T18:00:00+09:00") });
    stubAwaitingDay(() => false);

    render(<CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} />);

    // 分類の対象外のシーズン(店B)だけが「大会終了」になる
    await waitFor(() => expect(screen.getAllByText("大会終了")).toHaveLength(1));
    const finishedCard = screen.getByText("大会終了").closest("[class*='cursor-pointer']")!;
    expect(finishedCard.textContent).toContain("店B");
  });

  // 開いたまま待っている人にも、索引に載りしだい結果を出す
  // 索引に入らないまま終わる大会を、開いたままのパネルで隠し続けない
  it("開いたまま待つ期間(今日・昨日)を過ぎたら、分類待ちでも結果を出して確かめ直しをやめる", async () => {
    vi.useFakeTimers({
      toFake: ["Date", "setInterval", "clearInterval"],
      now: new Date("2026-10-18T23:59:30+09:00"),
    });
    const requests: string[] = [];
    stubAwaitingDay(() => false);
    const stubbed = vi.mocked(fetch);
    stubbed.mockImplementation(((original) => async (url: string) => {
      requests.push(url);
      return original(url);
    })(stubbed.getMockImplementation()!) as typeof fetch);

    render(<CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} date="2026-10-17" />);
    await waitFor(() => expect(screen.getAllByText("大会終了")).toHaveLength(1));
    await flushEffects();

    // 日付が 10/19 に変わってから最初の確かめ直し
    await act(async () => {
      vi.advanceTimersByTime(60 * 1000);
    });
    await waitFor(() => expect(screen.getAllByText("大会終了")).toHaveLength(2));
    // タイマーを止めるのは effect の後片付けなので、それを流してから時計を進める
    await flushEffects();

    // 確かめ直しはサーバの判定(recent_deck_archetypes)を取る。種類の照会(/deck_archetypes)では数えられない
    const pollRequests = () => requests.filter((url) => url.includes("/recent_deck_archetypes")).length;
    const settled = pollRequests();
    // ここまでに確かめ直しを数えられていること(数える対象を取り違えると、下の検査は必ず通ってしまう)
    expect(settled).toBeGreaterThan(0);
    await act(async () => {
      vi.advanceTimersByTime(5 * 60 * 1000);
    });
    expect(pollRequests()).toBe(settled);
  });

  it("分類待ちの間は確かめ直し、揃ったら結果を出す", async () => {
    vi.useFakeTimers({
      toFake: ["Date", "setInterval", "clearInterval"],
      now: new Date("2026-10-17T18:00:00+09:00"),
    });
    let indexed = false;
    stubAwaitingDay(() => indexed);

    render(<CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} />);
    await waitFor(() => expect(screen.getAllByText("大会終了")).toHaveLength(1));
    await flushEffects();

    indexed = true;
    await act(async () => {
      vi.advanceTimersByTime(60 * 1000);
    });

    await waitFor(() => expect(screen.getAllByText("大会終了")).toHaveLength(2));
  });

  it("分類の提供範囲より前のシーズンでは引かない", async () => {
    const requestedUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        requestedUrls.push(url);
        if (url.includes("/api/official_events")) return Response.json(EMPTY_EVENTS);
        return Response.json({
          count: 1,
          event_results: [
            { official_event_id: 1, cityleague_schedule_id: "2026s4", results: [{ rank: 1, deck_code: "a-1" }] },
          ],
        });
      }),
    );

    render(<CityleagueEvent league_type={1} setLeagueTypeCount={() => {}} />);

    await waitFor(() => expect(screen.getByText("本日の開催はありません")).toBeTruthy());
    expect(requestedUrls.some((url) => url.includes("/deck_archetypes"))).toBe(false);
  });
});
