// @vitest-environment jsdom
import { render, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import RecordHero from "@app/components/organisms/Record/Hero/RecordHero";

import { recordSkeletonHint } from "@app/utils/recordSkeletonHint";
import { summarizeMatches } from "@app/utils/matchStats";
import { RecordGetByIdResponseType } from "@app/types/record";

// 自由形式イベントの記録(イベント取得を1本モックするだけで描けるのでこれを使う)
const record = {
  id: "record-1",
  created_at: new Date("2026-09-01T00:00:00Z"),
  official_event_id: 0,
  tonamel_event_id: "",
  friend_id: "",
  user_id: "user-1",
  deck_id: "",
  deck_code_id: "",
  private_flg: false,
  ignore_stats_flg: false,
  regulation_id: 1,
  tcg_meister_url: "",
  memo: "",
  event_date: "2026-09-01T00:00:00Z",
  unofficial_event_id: "unofficial-1",
  tags: [],
} as unknown as RecordGetByIdResponseType;

// イベント(自由形式)と使用デッキの取得をまとめてモックする
function stubEventFetch(title = "ジムバトル") {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/decks/")) {
        return Response.json({
          id: "deck-1",
          name: "リザードンex",
          pokemon_sprites: [{ id: "0006", position: 1 }],
        });
      }
      return Response.json({
        id: "unofficial-1",
        title,
        date: "2026-09-01T00:00:00Z",
      });
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/*
 * 自動 cleanup は入っていない(vitest の globals を有効にしていないため、
 * @testing-library/react が afterEach を登録できない)。前のテストの描画が
 * document に残るので、document 全体を見る screen ではなく container の中で探す。
 */
describe("RecordHero", () => {
  it("イベント名は空白で行を分けるが、「30th CELEBRATION」は割らない", async () => {
    stubEventFetch("30th CELEBRATION スペシャルメダルグランプリ");

    const { container } = render(
      <RecordHero record={record} setRecord={() => {}} stats={summarizeMatches([])} />,
    );

    const heading = await waitFor(() => {
      const found = container.querySelector("h3");
      expect(found?.textContent).toContain("スペシャルメダルグランプリ");
      return found!;
    });

    expect(Array.from(heading.children).map((line) => line.textContent)).toEqual([
      "30th CELEBRATION",
      "スペシャルメダルグランプリ",
    ]);
  });

  it.each(["マスターリーグ 本戦", "シニアリーグ 1日目大会", "ジュニアリーグ 2日目大会"])(
    "「%s」は 1 行にまとめる",
    async (league) => {
      stubEventFetch(`チャンピオンズリーグ2027 横浜 ${league}`);

      const { container } = render(
        <RecordHero record={record} setRecord={() => {}} stats={summarizeMatches([])} />,
      );

      const heading = await waitFor(() => {
        const found = container.querySelector("h3");
        expect(found?.textContent).toContain(league.split(" ")[1]);
        return found!;
      });

      expect(Array.from(heading.children).map((line) => line.textContent)).toEqual([
        "チャンピオンズリーグ2027",
        "横浜",
        league,
      ]);
    },
  );

  it.each([
    ["トレカアライブ決勝大会（ポケモンカード）", ["トレカアライブ決勝大会", "（ポケモンカード）"]],
    // （）書きの中の空白では分けない
    ["おのけん杯（30th CELEBRATION　BOX争奪戦）", ["おのけん杯", "（30th CELEBRATION　BOX争奪戦）"]],
    // 空白の後ろの（）書き。空白でも分けるので、結果は 2 行になる
    ["ハレツーバトル (13時の部)", ["ハレツーバトル", "(13時の部)"]],
  ])("イベント名は末尾の（）書きの前でも行を分ける: %s", async (title, lines) => {
    stubEventFetch(title);

    const { container } = render(
      <RecordHero record={record} setRecord={() => {}} stats={summarizeMatches([])} />,
    );

    const heading = await waitFor(() => {
      const found = container.querySelector("h3");
      expect(found?.children.length).toBe(lines.length);
      return found!;
    });

    expect(Array.from(heading.children).map((line) => line.textContent)).toEqual(lines);
  });

  it("途中の（）では行を分けない", async () => {
    stubEventFetch("リーリエの決心(SR)争奪戦");

    const { container } = render(
      <RecordHero record={record} setRecord={() => {}} stats={summarizeMatches([])} />,
    );

    await waitFor(() =>
      expect(container.querySelector("h3")?.textContent).toBe("リーリエの決心(SR)争奪戦"),
    );
    expect(container.querySelector("h3")?.children.length).toBe(0);
  });

  it("イベント名は【】の後ろでも行を分ける", async () => {
    stubEventFetch("【初心者歓迎】ジムバトル スペシャル");

    const { container } = render(
      <RecordHero record={record} setRecord={() => {}} stats={summarizeMatches([])} />,
    );

    const heading = await waitFor(() => {
      const found = container.querySelector("h3");
      expect(found?.textContent).toContain("スペシャル");
      return found!;
    });

    expect(Array.from(heading.children).map((line) => line.textContent)).toEqual([
      "【初心者歓迎】",
      "ジムバトル",
      "スペシャル",
    ]);
  });

  it("Tonamel のイベント名も【】の後ろで行を分ける", async () => {
    stubEventFetch("【第3回】バトルフェス スタンダード");
    const tonamelRecord = {
      ...record,
      tonamel_event_id: "ABCDE",
      unofficial_event_id: "",
    } as RecordGetByIdResponseType;

    const { container } = render(
      <RecordHero record={tonamelRecord} setRecord={() => {}} stats={summarizeMatches([])} />,
    );

    const heading = await waitFor(() => {
      const found = container.querySelector("h3");
      expect(found?.textContent).toContain("スタンダード");
      return found!;
    });

    expect(Array.from(heading.children).map((line) => line.textContent)).toEqual([
      "【第3回】",
      "バトルフェス",
      "スタンダード",
    ]);
  });

  it("対戦結果が0件でも戦績パネルを出す", async () => {
    stubEventFetch();

    const { container } = render(
      <RecordHero record={record} setRecord={() => {}} stats={summarizeMatches([])} />,
    );
    const hero = within(container);

    await waitFor(() => expect(hero.getByText("ジムバトル")).toBeTruthy());

    // パネルを消すとイベント情報だけが全幅に伸び、対戦を1件足した瞬間にカードが組み替わる
    expect(hero.getByLabelText("勝率なし")).toBeTruthy();
  });

  it("対戦一覧の取得中は戦績パネルの骨格のままにする", async () => {
    stubEventFetch();

    const { container } = render(
      <RecordHero
        record={record}
        setRecord={() => {}}
        stats={summarizeMatches([])}
        loadingStats={true}
      />,
    );
    const hero = within(container);

    await waitFor(() => expect(hero.getByText("ジムバトル")).toBeTruthy());

    // 取得中の total 0 は「対戦0件」と見分けが付かないので、確定するまで「-」は出さない
    expect(hero.queryByLabelText("勝率なし")).toBeNull();
  });

  it("使用デッキが未登録でも区画を残す", async () => {
    stubEventFetch();

    const { container } = render(
      <RecordHero record={record} setRecord={() => {}} stats={summarizeMatches([])} />,
    );
    const hero = within(container);

    await waitFor(() => expect(hero.getByText("ジムバトル")).toBeTruthy());

    // 区画ごと消すと、ローディングの骨格(使用デッキを必ず出す)から実体へ変わる瞬間に
    // カードが 108.5px 縮む
    expect(hero.getByText("使用デッキ")).toBeTruthy();
    expect(hero.getByText("未登録")).toBeTruthy();
  });

  it("使用デッキの有無を、記録詳細の骨格の手がかりとして覚える", async () => {
    stubEventFetch();

    const { container, rerender } = render(
      <RecordHero record={record} setRecord={() => {}} stats={summarizeMatches([])} />,
    );
    await waitFor(() => expect(within(container).getByText("未登録")).toBeTruthy());
    expect(recordSkeletonHint(record.id).hasDeck).toBe(false);

    // 詳細ページでデッキを登録したら、次に開くときは「登録あり」の骨格にする
    rerender(
      <RecordHero
        record={{ ...record, deck_id: "deck-1" }}
        setRecord={() => {}}
        stats={summarizeMatches([])}
      />,
    );
    await waitFor(() => expect(within(container).getByText("リザードンex")).toBeTruthy());
    expect(recordSkeletonHint(record.id).hasDeck).toBe(true);
  });

  it("集計対象外・タグも、変えるたびに骨格の手がかりとして覚え直す", async () => {
    stubEventFetch();
    const shown = { ...record, id: "record-shape" };

    const { container, rerender } = render(
      <RecordHero record={shown} setRecord={() => {}} stats={summarizeMatches([])} />,
    );
    await waitFor(() => expect(within(container).getByText("未登録")).toBeTruthy());
    expect(recordSkeletonHint("record-shape")).toMatchObject({ ignoreStats: false, tags: [] });

    const tags = [{ id: "t1", name: "調整中", color: "", text_color: "", preset_flg: false }];
    rerender(
      <RecordHero
        record={{ ...shown, ignore_stats_flg: true, tags } as unknown as typeof record}
        setRecord={() => {}}
        stats={summarizeMatches([])}
      />,
    );
    expect(recordSkeletonHint("record-shape")).toMatchObject({ ignoreStats: true, tags });
  });

  // 帯が実体で初めて出ると、カード1枚ぶん下がずれる
  it("集計対象外の記録では、イベントを待つあいだの骨格にも帯を出す", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));

    const { container } = render(
      <RecordHero
        record={{ ...record, ignore_stats_flg: true }}
        setRecord={() => {}}
        stats={summarizeMatches([])}
      />,
    );
    expect(within(container).getByText("この記録は戦績集計に含まれていません")).toBeTruthy();
  });

  it("使用デッキが登録済みならデッキ名を出す", async () => {
    stubEventFetch();

    const { container } = render(
      <RecordHero
        record={{ ...record, deck_id: "deck-1" }}
        setRecord={() => {}}
        stats={summarizeMatches([])}
      />,
    );
    const hero = within(container);

    await waitFor(() => expect(hero.getByText("リザードンex")).toBeTruthy());
    expect(hero.queryByText("未登録")).toBeNull();
  });
});
