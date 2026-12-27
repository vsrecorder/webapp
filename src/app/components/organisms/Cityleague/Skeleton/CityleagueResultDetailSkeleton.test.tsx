// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import CityleagueResultByOfficialEventId from "@app/components/organisms/Cityleague/CityleagueResultByOfficialEventId";
import CityleagueResultDetailSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultDetailSkeleton";

import { CityleagueResultType } from "@app/types/cityleague_result";
import { DeckArchetypeMap } from "@app/types/deck_archetype";
import { OfficialEventType } from "@app/types/official_event";
import { toCityleagueDetailEvent } from "@app/utils/cityleagueResultDetail";
import {
  cityleagueResultSkeletonHint,
  rememberCityleagueEvent,
  rememberCityleagueResult,
} from "@app/utils/cityleagueResultSkeletonHint";

vi.mock("@app/components/organisms/Cityleague/CityleagueResultCard", () => ({
  default: () => <div data-testid="card" />,
}));
vi.mock("@app/components/atoms/Floating/ScrollUpFloating", () => ({ default: () => null }));

// 登録の案内(CityleagueGuestSignUpCard)がログイン中かどうかを読む。検索から来る人と同じ未ログインを既定にする
const session = vi.hoisted(() => ({ status: "unauthenticated" }));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: session.status }),
}));
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: () => {} }));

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
});

const event = {
  id: 10,
  title: "シティリーグ2027 シーズン2",
  shop_name: "GIRAFULLなんば店",
  date: new Date("2026-12-20T00:00:00+09:00"),
  league_title: "シニア",
  prefecture_name: "大阪府",
  environment_title: "ハドウシーカー",
} as OfficialEventType;

const resultOf = (id: number, ranks: number[], noDeckCode: number[] = []) =>
  ({
    cityleague_schedule_id: "2027s2",
    official_event_id: id,
    league_type: 3,
    date: event.date,
    event_detail_result_url: "https://players.pokemon-card.com/event/detail/10/result",
    results: ranks.map((rank, i) => ({
      player_id: `p${i}`,
      player_name: `選手${i}`,
      rank,
      point: 0,
      deck_code: noDeckCode.includes(i) ? "" : `D-${i}`,
    })),
  }) as CityleagueResultType;

const archetypesOf = (result: CityleagueResultType) =>
  Object.fromEntries(
    result.results
      .filter(({ deck_code }) => deck_code)
      .map(({ deck_code }, i) => [
        deck_code,
        {
          deckCode: deck_code,
          archetypeName: `デッキ${i}`,
          variantName: "基本型",
          label: `デッキ${i} 基本型`,
          sprites: [],
        },
      ]),
  ) as DeckArchetypeMap;

// 棒の下に見えない形で敷いた文字を除いた、読める文字
function readableText(root: HTMLElement) {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(".invisible, [aria-hidden]").forEach((e) => e.remove());
  return copy.textContent?.replace(/\s+/g, " ").trim();
}

const infoCard = (root: HTMLElement) =>
  root.querySelector<HTMLElement>(".bg-linear-to-br")!.parentElement!;

const cardCounts = (root: HTMLElement) =>
  [...root.querySelectorAll("section > .grid")].map((grid) => grid.children.length);

describe("シティリーグ結果(個別)の骨格", () => {
  it("何も分からないときは、オープンリーグの16名の形で、決まった文だけを読める形で出す", () => {
    const { container } = render(<CityleagueResultDetailSkeleton />);

    expect(cardCounts(container)).toEqual([1, 1, 2, 4, 8]);
    const text = readableText(container);
    for (const fixed of ["シティリーグ結果一覧", "ベスト16", "公式サイトの結果ページを見る"]) {
      expect(text).toContain(fixed);
    }
    expect(text).not.toMatch(/〇|オープンリーグ|\d名/);
    // 見出しは実体だけが持つ。骨格のリンクやボタンは押せない
    expect(container.querySelector("h1, h2")).toBeNull();
    expect(container.firstElementChild?.hasAttribute("inert")).toBe(true);
  });

  it("一覧で全員ぶんの分類が分かっていれば、情報カードと節が実体と同じ中身になる", () => {
    const result = resultOf(10, [1, 2, 3, 3, 5, 5, 5, 5], [2]);
    const archetypes = archetypesOf(result);
    rememberCityleagueResult(event, result, archetypes);

    const skeleton = render(
      <CityleagueResultDetailSkeleton withDeckArchetype hint={cityleagueResultSkeletonHint(10)} />,
    ).container;
    const real = render(
      <CityleagueResultByOfficialEventId
        event={event}
        cityleagueResult={result}
        deckArchetypes={archetypes}
      />,
    ).container;

    expect(skeleton.querySelectorAll(".invisible")).toHaveLength(0);
    expect(infoCard(skeleton).textContent).toBe(infoCard(real).textContent);
    expect(cardCounts(skeleton)).toEqual(cardCounts(real));
    const headings = (root: HTMLElement) =>
      [...root.querySelectorAll("section")].map((s) => s.firstElementChild?.textContent);
    expect(headings(skeleton)).toEqual(headings(real));
  });

  it("未ログインの人への登録の案内は、骨格にも実体にも、優勝の節のすぐ下に同じ中身で置く", () => {
    const result = resultOf(12, [1, 2, 3, 3, 5, 5, 5, 5]);

    const skeleton = render(<CityleagueResultDetailSkeleton />).container;
    const real = render(
      <CityleagueResultByOfficialEventId event={event} cityleagueResult={result} />,
    ).container;

    for (const root of [skeleton, real]) {
      const guides = root.querySelectorAll('aside[aria-label="バトレコの紹介"]');
      expect(guides).toHaveLength(1);
      // 先頭の節(優勝)の次、2 つめの節(準優勝)の前
      const sections = root.querySelectorAll("section");
      expect(guides[0].previousElementSibling).toBe(sections[0]);
      expect(guides[0].nextElementSibling).toBe(sections[1]);
    }
    expect(skeleton.querySelector("aside")!.innerHTML).toBe(real.querySelector("aside")!.innerHTML);
  });

  it("ログイン中の人には、骨格にも実体にも登録の案内を置かない", () => {
    session.status = "authenticated";
    const result = resultOf(13, [1, 2, 3, 3, 5, 5, 5, 5]);

    const skeleton = render(<CityleagueResultDetailSkeleton />).container;
    const real = render(
      <CityleagueResultByOfficialEventId event={event} cityleagueResult={result} />,
    ).container;

    expect(skeleton.querySelector("aside")).toBeNull();
    expect(real.querySelector("aside")).toBeNull();
  });

  it("一覧が落とした9位以下は、人数だけ戻してデッキ名は棒にする", () => {
    const full = resultOf(11, [1, 2, 3, 3, 5, 5, 5, 5]);
    rememberCityleagueResult(
      event,
      { ...full, unlisted: { count: 8, deck_code_count: 7 } },
      archetypesOf(full),
    );

    const { container } = render(
      <CityleagueResultDetailSkeleton hint={cityleagueResultSkeletonHint(11)} />,
    );

    expect(cardCounts(container)).toEqual([1, 1, 2, 4, 8]);
    const text = readableText(container);
    expect(text).toContain("入賞 16名");
    expect(text).toContain("デッキコード 15件");
    expect(text).toContain("入賞16名のうち、15名のデッキコードを掲載しています。");
    expect(text).toContain("デッキ7(基本型)");
    // デッキ名が分からないのはベスト16の行だけ
    expect(container.querySelectorAll("dl .invisible")).toHaveLength(1);
  });

  it("優勝デッキの呼び名が分からなければ、要約文は棒にする", () => {
    rememberCityleagueResult(event, resultOf(12, [1, 2]));
    const { container } = render(
      <CityleagueResultDetailSkeleton hint={cityleagueResultSkeletonHint(12)} />,
    );

    const text = readableText(container);
    expect(text).toContain("GIRAFULLなんば店");
    expect(text).not.toContain("の結果です");
  });

  it("大会のことだけ分かっていれば、シニア・ジュニアは8名の形にする", () => {
    rememberCityleagueEvent(13, toCityleagueDetailEvent(event));
    const { container } = render(
      <CityleagueResultDetailSkeleton hint={cityleagueResultSkeletonHint(13)} />,
    );

    expect(cardCounts(container)).toEqual([1, 1, 2, 4]);
    const text = readableText(container);
    expect(text).toContain("シニアリーグ");
    expect(text).not.toMatch(/〇|\d名/);
  });
});
