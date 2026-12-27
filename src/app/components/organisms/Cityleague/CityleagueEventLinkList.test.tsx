// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import CityleagueEventLinkList from "@app/components/organisms/Cityleague/CityleagueEventLinkList";

import { OfficialEventType } from "@app/types/official_event";
import { cityleagueDateSkeletonHint, packCityleagueDates } from "@app/utils/cityleagueDateSkeletonHint";
import { cityleagueResultSkeletonHint } from "@app/utils/cityleagueResultSkeletonHint";

const EVENTS = [
  {
    id: 1115269,
    date: "2026-09-25T15:00:00Z",
    shop_name: "ブックオフプラス佐賀南部バイパス店",
    prefecture_name: "佐賀県",
    league_title: "オープン",
  },
  {
    id: 1115148,
    date: "2026-09-25T15:00:00Z",
    shop_name: "カードショップ楓",
    prefecture_name: "高知県",
    league_title: "オープン",
  },
] as unknown as OfficialEventType[];

afterEach(cleanup);

describe("CityleagueEventLinkList", () => {
  it("開催日ごとに見出しを立て、会場ごとに個別ページへリンクする", () => {
    render(<CityleagueEventLinkList events={EVENTS} />);

    // 上流は JST 0:00 を UTC に直した値で返す。JST の暦日で見出しにする
    expect(screen.getByRole("heading", { name: "2026年9月26日" })).toBeTruthy();
    expect(screen.getByText("2件")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /ブックオフプラス佐賀南部バイパス店/ }).getAttribute("href"),
    ).toBe("/cityleague_results/1115269");
  });

  it("見出しから開催日ページへリンクする", () => {
    render(<CityleagueEventLinkList events={EVENTS} />);

    expect(
      screen.getByRole("link", { name: /この日の結果をまとめて見る/ }).getAttribute("href"),
    ).toBe("/cityleague_results/dates/2026-09-26");
  });

  // 幅 360px では日付・件数・リンクが1行に入りきらず、「2026年12月26／日」「21／件」
  // 「…まとめて見／る」と3つとも途中で割れていた。寸法は jsdom では測れないので、
  // 途中で折らない指定と、狭い幅で文言を短くする指定を確かめる
  it("見出しの行の日付・件数・リンクは途中で折らず、狭い幅ではリンクの「この日の」を省く", () => {
    render(<CityleagueEventLinkList events={EVENTS} />);

    const heading = screen.getByRole("heading", { name: "2026年9月26日" });
    expect(heading.className).toContain("whitespace-nowrap");
    expect(screen.getByText("2件").className).toContain("whitespace-nowrap");
    // 入りきらないときは、リンクだけ次の行へ落とす
    expect(heading.parentElement!.className).toContain("flex-wrap");

    const link = screen.getByRole("link", { name: "この日の結果をまとめて見る" });
    expect(link.className).toContain("whitespace-nowrap");
    // 省くのは見た目だけ。読み上げは全文のまま
    expect(link.getAttribute("aria-label")).toBe("この日の結果をまとめて見る");
    expect(screen.getByText("この日の").className).toContain("max-[374px]:hidden");
    expect(link.textContent).toBe("この日の結果をまとめて見る");
  });

  // 開催日ページ自身で使うときは、自分へのリンクになるので出さない
  it("showDateLink={false} なら開催日ページへのリンクを出さない", () => {
    render(<CityleagueEventLinkList events={EVENTS} showDateLink={false} />);

    expect(screen.queryByRole("link", { name: /この日の結果をまとめて見る/ })).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("優勝デッキの呼び名と選手名を添える。呼び名が無ければ選手名だけ", () => {
    render(
      <CityleagueEventLinkList
        events={EVENTS}
        winners={{
          1115269: { playerName: "さとりく", deckName: "ドラパルトex(カーストボム型)" },
          1115148: { playerName: "なすほーみ", deckName: "" },
        }}
      />,
    );

    expect(screen.getByText("優勝：ドラパルトex(カーストボム型)（さとりく選手）")).toBeTruthy();
    expect(screen.getByText("優勝：なすほーみ選手")).toBeTruthy();
  });

  it("選手名の無い優勝者は、デッキの呼び名だけで出す", () => {
    render(
      <CityleagueEventLinkList
        events={EVENTS}
        winners={{ 1115269: { playerName: "", deckName: "ドラパルトex" } }}
      />,
    );

    expect(screen.getByText("優勝：ドラパルトex")).toBeTruthy();
    expect(screen.queryByText(/（選手）/)).toBeNull();
  });

  // 個別ページの骨格を、その大会の形にするため
  it("押したリンクの大会だけを覚える", () => {
    const seniorEvent = {
      id: 1115200,
      title: "シティリーグ2027 シーズン1",
      date: "2026-09-26T15:00:00Z",
      shop_name: "シニア会場",
      prefecture_name: "大阪府",
      league_title: "シニア",
      environment_title: "ハドウシーカー",
    } as unknown as OfficialEventType;
    render(<CityleagueEventLinkList events={[...EVENTS, seniorEvent]} />);

    // jsdom は画面の移動を実装していないので、既定の動作だけ止める
    const link = screen.getByRole("link", { name: /シニア会場/ });
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(screen.getByText("シニア会場"));

    expect(cityleagueResultSkeletonHint(1115200)).toEqual({
      event: {
        title: "シティリーグ2027 シーズン1",
        shop_name: "シニア会場",
        dateText: "2026年9月27日(日)",
        league_title: "シニア",
        prefecture_name: "大阪府",
        environment_title: "ハドウシーカー",
      },
    });
    expect(cityleagueResultSkeletonHint(1115269)).toEqual({});
  });

  // 開催日ページの骨格を、その日の形にするため
  it("「この日の結果をまとめて見る」を押すと、その日のことだけを覚える", () => {
    const dateHints = packCityleagueDates([
      { dateParam: "2026-09-26", leagueType: 1, shopName: "先頭の店" },
      { dateParam: "2026-09-25", leagueType: 1, shopName: "別の日の店" },
    ]);
    render(<CityleagueEventLinkList events={EVENTS} dateHints={dateHints} />);

    const link = screen.getByRole("link", { name: /この日の結果をまとめて見る/ });
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);

    expect(cityleagueDateSkeletonHint("2026-09-26")).toEqual({
      counts: [{ leagueTitle: "オープン", count: 1 }],
      leads: [{ shopName: "先頭の店" }],
    });
    expect(cityleagueDateSkeletonHint("2026-09-25")).toBeUndefined();
  });
});
