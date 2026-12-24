// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SWRConfig } from "swr";

vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));

import { sendGAEvent } from "@next/third-parties/google";

import NextTryNotes from "@app/components/organisms/Match/NextTryNotes";
import { todayJSTDateString } from "@app/utils/date";
import { recordSkeletonHint, rememberRecordNextTries } from "@app/utils/recordSkeletonHint";
import { MatchNextTryType } from "@app/types/match_next_try";

const items = [
  {
    match_id: "m2",
    record_id: "r2",
    deck_id: "d1",
    event_date: "2026-12-20",
    opponents_deck_info: "ドラパルトex",
    victory_flg: false,
    draw_flg: false,
    pokemon_sprites: [
      { id: "0282", position: 1 },
      { id: "0475", position: 2 },
    ],
    text: "ベンチを1枠あけておく",
  },
  {
    match_id: "m1",
    record_id: "r1",
    deck_id: "d1",
    event_date: "2026-12-13",
    opponents_deck_info: "",
    victory_flg: false,
    draw_flg: true,
    pokemon_sprites: [],
    text: "序盤はサポートを温存",
  },
];

function stubFetch(body: unknown, ok = true) {
  const fetchMock = vi.fn(async () => ({ ok, json: async () => body }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const DECK = "01DECK00000000000000000001";
const RECORD = "01RECORD000000000000000001";

// 記録の開催日は API の形(UTC 0時)で渡ってくる
function eventDateFromToday(days: number): string {
  const d = new Date(`${todayJSTDateString()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().replace(".000Z", "Z");
}

function renderNotes({
  deckId = DECK,
  eventDate = eventDateFromToday(0),
  recordId = RECORD,
} = {}) {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <NextTryNotes recordId={recordId} deckId={deckId} eventDate={eventDate} />
    </SWRConfig>,
  );
}

describe("NextTryNotes", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.mocked(sendGAEvent).mockClear();
  });

  it("今日の記録なら、同じデッキの「次に試すこと」を新しい順に出し、表示を1回だけ数える", async () => {
    const fetchMock = stubFetch({ next_tries: items });

    renderNotes();

    await waitFor(() => expect(screen.getByText("ベンチを1枠あけておく")).toBeTruthy());
    expect(screen.getByText("序盤はサポートを温存")).toBeTruthy();
    expect(screen.getByText("12/20 ・ vs ドラパルトex ・ 負け")).toBeTruthy();
    // 相手のデッキが空なら省く
    expect(screen.getByText("12/13 ・ 引き分け")).toBeTruthy();
    // 相手のデッキのスプライト。付けていない行は unknown で2枠を埋める
    expect(screen.getByAltText("282")).toBeTruthy();
    expect(screen.getByAltText("475")).toBeTruthy();
    expect(screen.getAllByAltText("unknown")).toHaveLength(2);

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/matches/next_tries?deck_id=${DECK}&exclude_record_id=${RECORD}&limit=3`,
      expect.anything(),
    );
    expect(sendGAEvent).toHaveBeenCalledTimes(1);
    expect(sendGAEvent).toHaveBeenCalledWith("event", "next_try_notes_impression", {
      place: "record_detail",
      count: 2,
    });
  });

  it("先の日付の記録(これから出る大会)でも出す", async () => {
    stubFetch({ next_tries: items });

    renderNotes({ eventDate: eventDateFromToday(3) });

    await waitFor(() => expect(screen.getByText("ベンチを1枠あけておく")).toBeTruthy());
  });

  it("使用デッキが未登録なら取りに行かず、何も出さない", () => {
    const fetchMock = stubFetch({ next_tries: items });

    const { container } = renderNotes({ deckId: "" });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.textContent).toBe("");
  });

  it("過去の記録では取りに行かず、何も出さない", () => {
    const fetchMock = stubFetch({ next_tries: items });

    const { container } = renderNotes({ eventDate: eventDateFromToday(-1) });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.textContent).toBe("");
  });

  it("0件なら何も出さない", async () => {
    const fetchMock = stubFetch({ next_tries: [] });

    const { container } = renderNotes();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container.textContent).toBe("");
    expect(sendGAEvent).not.toHaveBeenCalled();
  });

  it("取得に失敗したら何も出さない（フォームを壊さない）", async () => {
    const fetchMock = stubFetch({ error: "x" }, false);

    const { container } = renderNotes();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container.textContent).toBe("");
  });

  it("応答の形が違えば何も出さない", async () => {
    const fetchMock = stubFetch({ next_tries: [{ text: 1 }] });

    const { container } = renderNotes();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container.textContent).toBe("");
  });

  // 覚えた内容はテストをまたいで残るので、記録IDをテストごとに変える
  const known = (deckId: string): MatchNextTryType[] => [{ ...items[0], deck_id: deckId }];

  // 空で待つと、骨格にあったカードがいったん消えて、届いてからまた出る
  it("骨格で分かっていた分は、取り直しを待たずに出す", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    rememberRecordNextTries("r-known", known(DECK));

    renderNotes({ recordId: "r-known" });

    expect(screen.getByText("ベンチを1枠あけておく")).toBeTruthy();
  });

  it("使用デッキを変えたあとは、前のデッキの分を出さない", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    rememberRecordNextTries("r-changed", known("01DECK00000000000000000009"));

    const { container } = renderNotes({ recordId: "r-changed" });

    expect(container.textContent).toBe("");
  });

  it("取り直して無くなっていれば消し、骨格の手がかりも「無い」にする", async () => {
    stubFetch({ next_tries: [] });
    rememberRecordNextTries("r-gone", known(DECK));

    const { container } = renderNotes({ recordId: "r-gone" });

    await waitFor(() => expect(container.textContent).toBe(""));
    expect(recordSkeletonHint("r-gone").nextTries).toEqual([]);
  });

  it("取れた分を、次に開くときの骨格の手がかりとして覚える", async () => {
    stubFetch({ next_tries: items });

    renderNotes({ recordId: "r-remember" });

    await waitFor(() => expect(recordSkeletonHint("r-remember").nextTries).toHaveLength(2));
  });
});
