// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import CityleagueResult from "@app/components/organisms/Cityleague/CityleagueResult";

import { CityleagueResultType } from "@app/types/cityleague_result";
import { OfficialEventListItemType } from "@app/types/official_event";

// Swiper そのものはここでは試さない。作られたかどうかだけを見る
vi.mock("swiper/react", () => ({
  Swiper: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="swiper">{children}</div>
  ),
  SwiperSlide: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("swiper/modules", () => ({ A11y: {}, Pagination: {} }));
vi.mock("@app/components/organisms/Cityleague/CityleagueResultCard", () => ({
  default: ({
    result,
    withDeckArchetype,
  }: {
    result: { rank: number };
    withDeckArchetype?: boolean;
  }) => (
    <div data-testid="slide" data-with-deck-archetype={String(!!withDeckArchetype)}>
      {result.rank}位
    </div>
  ),
}));

const EVENT = {
  id: 1,
  title: "シティリーグ2027 シーズン1",
  date: new Date("2026-10-18T00:00:00+09:00"),
  shop_name: "会場",
  league_title: "オープン",
  prefecture_name: "東京都",
  environment_title: "環境",
} as unknown as OfficialEventListItemType;

const EVENT_RESULT = {
  cityleague_schedule_id: "2027s1",
  official_event_id: 1,
  league_type: 1,
  date: new Date("2026-10-18T00:00:00+09:00"),
  results: [1, 2, 3].map((rank) => ({
    player_id: String(rank),
    player_name: "選手",
    rank,
    point: 0,
    deck_code: "",
  })),
} as unknown as CityleagueResultType;

// 交差の通知を手で送れる IntersectionObserver
let intersect: () => void = () => {};
class FakeIntersectionObserver {
  constructor(callback: IntersectionObserverCallback) {
    intersect = () =>
      callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
  }
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CityleagueResult の deferSwiper", () => {
  it("画面に近づくまでは Swiper を作らず、優勝の1枚だけを同じ形で置く", () => {
    const { container } = render(
      <CityleagueResult event_result={EVENT_RESULT} official_event={EVENT} deferSwiper />,
    );

    expect(screen.queryByTestId("swiper")).toBeNull();
    expect(screen.getAllByTestId("slide").map((slide) => slide.textContent)).toEqual(["1位"]);
    // Swiper のサーバ描画と同じ入れ子(差し替えても見た目が変わらないように)
    expect(container.querySelector(".swiper > .swiper-wrapper > .swiper-slide")).not.toBeNull();
    expect(container.querySelector(".swiper > .swiper-pagination")).not.toBeNull();
  });

  it("画面に近づいたら Swiper に差し替え、2位以下も並べる", () => {
    render(<CityleagueResult event_result={EVENT_RESULT} official_event={EVENT} deferSwiper />);

    act(() => intersect());

    expect(screen.getByTestId("swiper")).toBeTruthy();
    expect(screen.getAllByTestId("slide").map((slide) => slide.textContent)).toEqual([
      "1位",
      "2位",
      "3位",
    ]);
  });

  it("指定しなければ最初から Swiper を作る(既定。モーダルなど、開いた時点で見るもの)", () => {
    render(<CityleagueResult event_result={EVENT_RESULT} official_event={EVENT} />);

    expect(screen.getByTestId("swiper")).toBeTruthy();
  });
});

describe("CityleagueResult の詳細ページへのリンク", () => {
  // 一覧にはこのカードが会場の数だけ並ぶ。見た目の文言はどれも同じなので、
  // どの大会へのリンクかを、読み上げ(とリンクを読む検索エンジン)に伝える
  it("見た目の文言はそのままに、どの大会の結果かをリンクの名前に補う", () => {
    render(<CityleagueResult event_result={EVENT_RESULT} official_event={EVENT} />);

    const link = screen.getByRole("link", { name: /このイベント結果の詳細ページを見る/ });
    expect(link.getAttribute("href")).toBe("/cityleague_results/1");
    expect(link.textContent).toContain("（会場・東京都）");
    // 補ったぶんは画面には出さない
    expect(link.querySelector(".sr-only")?.textContent).toBe("（会場・東京都）");
  });
});

describe("CityleagueResult の withDeckArchetype", () => {
  const slideFlags = () =>
    screen.getAllByTestId("slide").map((slide) => slide.dataset.withDeckArchetype);

  it("種類が付くシーズンの大会では、カードに種類の行を出させる(デッキコードの無い入賞も unknown＋未掲載で揃える)", () => {
    render(<CityleagueResult event_result={EVENT_RESULT} official_event={EVENT} />);
    act(() => intersect());

    expect(slideFlags()).toEqual(["true", "true", "true"]);
  });

  it("deferSwiper の仮置きの1枚にも渡す", () => {
    render(<CityleagueResult event_result={EVENT_RESULT} official_event={EVENT} deferSwiper />);

    expect(slideFlags()).toEqual(["true"]);
  });

  it("旧シーズンの大会では出させない", () => {
    render(
      <CityleagueResult
        event_result={{ ...EVENT_RESULT, cityleague_schedule_id: "2026s4" }}
        official_event={EVENT}
      />,
    );
    act(() => intersect());

    expect(slideFlags()).toEqual(["false", "false", "false"]);
  });
});

describe("CityleagueResult の New の印", () => {
  const eventAt = (date: Date) => ({ ...EVENT, date }) as OfficialEventListItemType;
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);

  it("開催から 36 時間以内なら、開催日と同じ行に出す(チップの列に置くと折り返してカードが伸びる)", () => {
    render(<CityleagueResult event_result={EVENT_RESULT} official_event={eventAt(hoursAgo(10))} />);

    const mark = screen.getByText("New");
    expect(mark.closest(".flex-wrap")).toBeNull();
    expect(mark.closest(".text-default-500")?.textContent).toMatch(/^\d{4}年.+New$/);
  });

  it("36 時間を過ぎたら出さない", () => {
    render(<CityleagueResult event_result={EVENT_RESULT} official_event={eventAt(hoursAgo(37))} />);

    expect(screen.queryByText("New")).toBeNull();
  });
});
