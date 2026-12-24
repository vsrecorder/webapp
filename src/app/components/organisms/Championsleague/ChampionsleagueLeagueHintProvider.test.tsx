// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import {
  ChampionsleagueLeagueHintLoader,
  ChampionsleagueLeagueHintProvider,
  useChampionsleagueLeagueHint,
} from "@app/components/organisms/Championsleague/ChampionsleagueLeagueHintProvider";

import {
  ChampionsleagueLeagueView,
  championsleagueLeagueSkeletonHint,
} from "@app/utils/championsleagueLeagueSkeletonHint";

afterEach(cleanup);

const view = (leagueName: string): ChampionsleagueLeagueView => ({
  scheduleTitle: "チャンピオンズリーグ2025 東京",
  leagueName,
  term: "2025年3月8日 〜 2025年3月9日",
  resultCount: 16,
  deckCodeCount: 16,
  summary: "要約文",
  events: [],
});

function Probe({ href }: { href: string }) {
  return <p>{useChampionsleagueLeagueHint(href)?.leagueName ?? "なし"}</p>;
}

describe("ChampionsleagueLeagueHintProvider", () => {
  it("サーバの描画から手がかりを渡し、画面の記憶にも写す", () => {
    const href = "/cityleague_results/championsleagues/a/master";
    const page = (
      <ChampionsleagueLeagueHintProvider href={href} hint={view("マスターリーグ")}>
        <Probe href={href} />
      </ChampionsleagueLeagueHintProvider>
    );

    expect(renderToString(page)).toContain("マスターリーグ");
    expect(championsleagueLeagueSkeletonHint(href)).toBeUndefined();

    render(page);
    expect(championsleagueLeagueSkeletonHint(href)?.leagueName).toBe("マスターリーグ");
  });

  it("手がかりが無ければ、何も覚えない", () => {
    const href = "/cityleague_results/championsleagues/b/master";
    const { container } = render(
      <ChampionsleagueLeagueHintProvider href={href} hint={undefined}>
        <Probe href={href} />
      </ChampionsleagueLeagueHintProvider>,
    );

    expect(container.textContent).toBe("なし");
    expect(championsleagueLeagueSkeletonHint(href)).toBeUndefined();
  });
});

describe("ChampionsleagueLeagueHintLoader", () => {
  it("リンク先の区分ページのことを、届いた時点で覚える(画面には何も出さない)", () => {
    const { container } = render(
      <ChampionsleagueLeagueHintLoader
        views={{
          "/cityleague_results/championsleagues/c/senior": view("シニアリーグ"),
          "/cityleague_results/championsleagues/c/junior": view("ジュニアリーグ"),
        }}
      />,
    );

    expect(container.innerHTML).toBe("");
    expect(
      championsleagueLeagueSkeletonHint("/cityleague_results/championsleagues/c/senior")
        ?.leagueName,
    ).toBe("シニアリーグ");
    expect(
      championsleagueLeagueSkeletonHint("/cityleague_results/championsleagues/c/junior")
        ?.leagueName,
    ).toBe("ジュニアリーグ");
    expect(
      championsleagueLeagueSkeletonHint("/cityleague_results/championsleagues/c/master"),
    ).toBeUndefined();
  });
});
