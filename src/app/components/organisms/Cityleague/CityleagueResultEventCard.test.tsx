// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import CityleagueResultEventCard from "@app/components/organisms/Cityleague/CityleagueResultEventCard";

import { toCityleagueDetailEvent } from "@app/utils/cityleagueResultDetail";

afterEach(cleanup);

const event = toCityleagueDetailEvent({
  title: "シティリーグ2027 シーズン2",
  shop_name: "GIRAFULLなんば店",
  league_title: "シニア",
  prefecture_name: "大阪府",
  environment_title: "ハドウシーカー",
  date: new Date("2026-12-20T00:00:00+09:00"),
});

const results = [{ rank: 1, player_name: "選手A", deck_code: "D-1" }];

describe("CityleagueResultEventCard", () => {
  it("見出し(h1)に、大会名・店舗名・開催日が空白で区切って入る", () => {
    const { container } = render(
      <CityleagueResultEventCard event={event} results={results} deckNameOf={() => "ドラパルトex"} />,
    );

    const headings = container.querySelectorAll("h1");

    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toBe(
      "シティリーグ2027 シーズン2 GIRAFULLなんば店 2026年12月20日(日)",
    );
  });

  it("骨格として出すときは、見出し要素にしない(実体と二重にしない)が、並びは同じ", () => {
    const real = render(
      <CityleagueResultEventCard event={event} results={results} deckNameOf={() => "ドラパルトex"} />,
    );
    const realLines = [...real.container.querySelectorAll("h1 > span")].map((line) => line.className);
    cleanup();

    const { container } = render(
      <CityleagueResultEventCard
        event={event}
        results={results}
        deckNameOf={() => "ドラパルトex"}
        skeleton={{ event: true, results: true, deckName: () => true }}
      />,
    );

    expect(container.querySelector("h1")).toBeNull();
    expect(realLines).toHaveLength(3);
    // 骨格では h1 の代わりの div の直下に、同じ 3 行が同じクラスで並ぶ
    const skeletonLines = [...container.querySelectorAll("span")]
      .filter((line) => realLines.includes(line.className))
      .map((line) => line.className);
    expect(skeletonLines).toEqual(realLines);
  });
});
