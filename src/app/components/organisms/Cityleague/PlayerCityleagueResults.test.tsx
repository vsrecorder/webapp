// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import PlayerCityleagueResults from "@app/components/organisms/Cityleague/PlayerCityleagueResults";

import { cityleagueResultSkeletonHint } from "@app/utils/cityleagueResultSkeletonHint";

vi.mock("swiper/react", () => ({
  Swiper: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SwiperSlide: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("swiper/modules", () => ({ A11y: {}, Pagination: {} }));
vi.mock("@app/components/atoms/ZoomableDeckImage", () => ({ default: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const RESULT = {
  official_event_id: 1170198,
  league_type: 3,
  date: "2026-12-20T00:00:00+09:00",
  event_title: "シティリーグ2027 シーズン2",
  shop_name: "GIRAFULLなんば店",
  prefecture_name: "大阪府",
  environment_title: "ハドウシーカー",
  rank: 5,
  point: 0,
  deck_code: "",
  event_detail_result_url: "",
};

async function press(result: typeof RESULT) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ season: "2027", count: 1, results: [result] })),
  );
  render(<PlayerCityleagueResults season="2027" />);

  const link = await screen.findByRole("link", { name: /このイベントの結果を見る/ });
  // jsdom は画面の移動を実装していないので、既定の動作だけ止める
  link.addEventListener("click", (e) => e.preventDefault());
  fireEvent.click(link);
}

it("押した大会の情報を、個別ページの骨格に引き継ぐ", async () => {
  await press(RESULT);

  expect(cityleagueResultSkeletonHint(1170198)).toEqual({
    event: {
      title: "シティリーグ2027 シーズン2",
      shop_name: "GIRAFULLなんば店",
      dateText: "2026年12月20日(日)",
      league_title: "シニア",
      prefecture_name: "大阪府",
      environment_title: "ハドウシーカー",
    },
  });
});

it("大会の情報が欠けた入賞は引き継がない", async () => {
  await press({ ...RESULT, official_event_id: 99, event_title: "", shop_name: "" });

  expect(cityleagueResultSkeletonHint(99)).toEqual({});
});
