// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import CityleagueUpcomingEvent from "@app/components/organisms/Cityleague/CityleagueUpcomingEvent";
import CityleagueResultDetailSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultDetailSkeleton";

import { CityleagueUpcomingInfo } from "@app/utils/cityleagueUpcoming";
import { getSignUpPromptState, resetSignUpPromptForTest } from "@app/utils/signUpPrompt";

const session = vi.hoisted(() => ({ status: "unauthenticated" }));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: session.status }),
}));

const sendGAEvent = vi.hoisted(() => vi.fn());
vi.mock("@next/third-parties/google", () => ({ sendGAEvent }));

// 登録ボタン群の先読みは Firebase を引くので、ここでは読み込まない
vi.mock("@app/components/molecules/SignIn/LazySocialSignIn", () => ({
  preloadSocialSignIn: vi.fn(),
}));

// 固定バーが使う。jsdom には無い
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    disconnect() {}
  },
);

afterEach(() => {
  cleanup();
  session.status = "unauthenticated";
  sendGAEvent.mockClear();
  resetSignUpPromptForTest();
});

const upcoming: CityleagueUpcomingInfo = {
  id: 1170537,
  status: "scheduled",
  title: "シティリーグ2027 シーズン2",
  shop_name: "テストの店 秋葉原店",
  address: "東京都千代田区外神田1-2-3",
  prefecture_name: "東京都",
  league_title: "オープン",
  environment_title: "ハドウシーカー",
  regulation_title: "スタンダード",
  standard_regulation_marks: "H・I・J",
  capacity: 64,
  dateParam: "2027-01-09",
  dateText: "2027年1月9日(土)",
  startTime: "10:00",
};

describe("CityleagueUpcomingEvent", () => {
  it("見出し(h1)は結果のページと同じく、大会名・店舗名・開催日", () => {
    render(<CityleagueUpcomingEvent upcoming={upcoming} />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "シティリーグ2027 シーズン2 テストの店 秋葉原店 2027年1月9日(土)",
    );
  });

  it("いまの段階・開催情報・結果を載せる予定を出す", () => {
    const { container } = render(<CityleagueUpcomingEvent upcoming={upcoming} />);

    expect(screen.getByText("開催予定")).toBeTruthy();
    expect(screen.getByText(/の開催情報です。結果（優勝からベスト16までの入賞デッキ）は/)).toBeTruthy();

    const facts = Array.from(container.querySelectorAll("dl > div")).map((row) => [
      row.querySelector("dt")?.textContent,
      row.querySelector("dd")?.textContent,
    ]);
    expect(facts).toContainEqual(["開始", "10:00"]);
    expect(facts).toContainEqual(["住所", "東京都千代田区外神田1-2-3"]);
    expect(facts).toContainEqual(["定員", "64名"]);
  });

  it("開催後・結果待ちの大会では「結果待ち」と出す", () => {
    render(<CityleagueUpcomingEvent upcoming={{ ...upcoming, status: "held" }} />);

    expect(screen.getByText("結果待ち")).toBeTruthy();
    expect(screen.getByText(/で開催された/)).toBeTruthy();
  });

  // 検索から来た人(未ログイン)がログイン画面へ飛ばされないよう、ログインの要るページへはリンクしない
  it("対戦環境がまだ決まっていない大会では、空のかっこ(『』)を出さない", () => {
    const { container } = render(
      <CityleagueUpcomingEvent upcoming={{ ...upcoming, environment_title: "" }} />,
    );

    expect(container.textContent).not.toContain("『』");
    // 「対戦環境分析」へのリンクはほかの節にあるので、開催情報の表の中だけを見る
    expect(container.querySelector("dl")?.textContent).not.toContain("対戦環境");
  });

  it("未ログインの人には登録の入口を出し、リンクは未ログインでも読めるページだけにする", () => {
    render(<CityleagueUpcomingEvent upcoming={upcoming} />);

    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual([
      "/cityleague_results",
      "/guide/match-record",
      "/cityleague_results",
      "/cityleague_results/upcoming",
      "/deck_meta",
      "https://lab.vsrecorder.mobi",
    ]);

    fireEvent.click(screen.getByRole("button", { name: "無料ではじめる" }));
    expect(getSignUpPromptState()).toEqual({ isOpen: true, source: "cityleague_upcoming" });
    expect(sendGAEvent).toHaveBeenCalledWith("event", "signup_cta_click", {
      placement: "cityleague_upcoming",
    });
  });

  it("ログイン中の人には、この大会を選んだ状態の記録の作成へのリンクを出す", () => {
    session.status = "authenticated";
    render(<CityleagueUpcomingEvent upcoming={upcoming} />);

    const card = screen.getByRole("complementary", { name: "この大会の対戦を記録する" });
    expect(
      within(card).getByRole("link", { name: "この大会の記録を作成する" }).getAttribute("href"),
    ).toBe("/records/create?official_event_id=1170537&event_date=2027-01-09");
    expect(screen.queryByRole("button", { name: "無料ではじめる" })).toBeNull();
  });

  it("関連リンクの節は、渡されたものを末尾に置く", () => {
    const { container } = render(
      <CityleagueUpcomingEvent upcoming={upcoming} relatedSection={<div data-testid="related" />} />,
    );

    expect(container.firstElementChild?.lastElementChild).toBe(screen.getByTestId("related"));
  });
});

describe("結果がまだ載っていない大会の骨格", () => {
  // 見出し要素と inert 以外は実体と同じ。差し替わるときに 1px も動かない
  it("手がかりに開催情報があれば、結果の形ではなく開催情報のページをそのまま出す", () => {
    const real = render(<CityleagueUpcomingEvent upcoming={upcoming} />);
    const realText = real.container.textContent;
    const realClasses = Array.from(real.container.querySelectorAll("*")).map(
      (element) => element.getAttribute("class") ?? "",
    );
    cleanup();

    const skeleton = render(<CityleagueResultDetailSkeleton hint={{ upcoming }} />);

    expect(skeleton.container.textContent).toBe(realText);
    expect(
      Array.from(skeleton.container.querySelectorAll("*")).map(
        (element) => element.getAttribute("class") ?? "",
      ),
    ).toEqual(realClasses);
    // 骨格は押せなくして、見出し要素を持たない(実体と二重にならないように)
    expect(skeleton.container.firstElementChild?.hasAttribute("inert")).toBe(true);
    expect(skeleton.container.querySelectorAll("h1, h2")).toHaveLength(0);
    // 結果の形の骨格にある「入賞 ◯名」「デッキコード ◯件」の行は無い
    expect(skeleton.container.textContent).not.toContain("デッキコード");
  });
});
