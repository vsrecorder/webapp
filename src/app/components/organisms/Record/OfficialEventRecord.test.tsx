// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import OfficialEventRecord from "@app/components/organisms/Record/OfficialEventRecord";

import { OfficialEventGetByIdResponseType } from "@app/types/official_event";
import { RecordType } from "@app/types/record";

// jsdom は ResizeObserver を持たない。イベント名を流す ScrollingText が使う
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

/*
 * 一覧 API が付ける周辺情報(details)にイベントと対戦の集計を渡しておく。
 * こうするとカードは何も取りに行かず、渡したイベントだけで描画される。
 */
const recordDataWith = (event: Partial<OfficialEventGetByIdResponseType>): RecordType =>
  ({
    cursor: "c1",
    data: {
      id: "01M2J6M2XH8JVG6VZT4RF889TE",
      official_event_id: 1001,
      tonamel_event_id: "",
      unofficial_event_id: "",
      deck_id: "",
      event_date: "2026-12-06T00:00:00Z",
      created_at: "2026-12-06T00:00:00Z",
      regulation_id: 1,
      ignore_stats_flg: false,
      tags: [],
    },
    details: {
      official_event: {
        id: 1001,
        title: "テスト大会",
        type_id: 1,
        shop_name: "",
        venue: "",
        address: "",
        date: "2026-12-06T00:00:00Z",
        started_at: "",
        ended_at: "",
        ...event,
      },
      matches: { total: 0, wins: 0, losses: 0, draws: 0, has_group_match: false, has_bo3: false },
    },
  }) as unknown as RecordType;

describe("OfficialEventRecord の会場", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("大型大会のように店舗名が無いときは、会場(venue)を出す", () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]")));
    render(
      <OfficialEventRecord
        recordData={recordDataWith({
          title: "ポケモンカードゲーム チャンピオンズリーグ2027 横浜",
          type_id: 1,
          shop_name: "",
          venue: "パシフィコ横浜",
        })}
        enableDisplayRecordModal={false}
      />,
    );

    expect(screen.getByText("パシフィコ横浜")).toBeTruthy();
  });

  it("店舗開催のイベントは、これまでどおり店舗名を出す", () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]")));
    render(
      <OfficialEventRecord
        recordData={recordDataWith({
          title: "ジムバトル",
          type_id: 4,
          shop_name: "カードショップ テスト店",
          venue: "テストビル 3F",
        })}
        enableDisplayRecordModal={false}
      />,
    );

    expect(screen.getByText("カードショップ テスト店")).toBeTruthy();
    expect(screen.queryByText("テストビル 3F")).toBeNull();
  });
});
