// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRecordCard } from "@app/components/organisms/Record/useRecordCard";

import { RecordType } from "@app/types/record";
import { notifyDeckCodeSpritesChanged } from "@app/utils/deckCodeSpriteClient";

// 通知はカレンダーと「記録中」のバーも取り直させるが、ここではカードの追随だけを見る
vi.mock("@app/utils/recordingNowClient", () => ({ refreshRecordingNow: () => {} }));

const deckSprites = [
  { id: "0887", position: 1 },
  { id: "0477", position: 2 },
];
const versionSprites = [
  { id: "0887", position: 1 },
  { id: "0006", position: 2 },
];

// 一覧 API が周辺情報(details)を付けた記録。カードは自分では何も取りに行かない
function makeRecord(id: string, deckCodeSprites?: typeof versionSprites): RecordType {
  return {
    cursor: id,
    data: {
      id,
      deck_id: "deck1",
      deck_code_id: "dc1",
      official_event_id: 0,
      tonamel_event_id: "",
      unofficial_event_id: "ue1",
      tags: [],
    },
    details: {
      deck: { id: "deck1", name: "ドラパルト", pokemon_sprites: deckSprites },
      matches: { total: 0, wins: 0, losses: 0, draws: 0, has_group_match: false, has_bo3: false },
      ...(deckCodeSprites
        ? { deck_code: { id: "dc1", pokemon_sprites: deckCodeSprites } }
        : {}),
    },
  } as unknown as RecordType;
}

// 記録は描画の外で作って渡す。描画のたびに作り直すと、フックが「一覧の取り直しで記録が
// 差し替わった」とみなして state を入れ直し続ける
function renderCard(recordData: RecordType) {
  return renderHook(() => useRecordCard({ recordData, eventLoading: false }));
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useRecordCard のスプライト", () => {
  it("表示中にバージョンのスプライトが変わったら、取り直さずにその場で追随する", () => {
    const { result } = renderCard(makeRecord("r1", []));

    // 未設定のバージョンはデッキのスプライト
    expect(result.current.deckSprites).toEqual(deckSprites);

    act(() => {
      notifyDeckCodeSpritesChanged({ id: "dc1", pokemon_sprites: versionSprites });
    });
    expect(result.current.deckSprites).toEqual(versionSprites);

    // 未設定に戻したらデッキのスプライトへ戻る
    act(() => {
      notifyDeckCodeSpritesChanged({ id: "dc1", pokemon_sprites: [] });
    });
    expect(result.current.deckSprites).toEqual(deckSprites);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("別のバージョンの変更では変わらない", () => {
    const { result } = renderCard(makeRecord("r1", versionSprites));

    act(() => {
      notifyDeckCodeSpritesChanged({ id: "dc2", pokemon_sprites: [{ id: "0025", position: 1 }] });
    });

    expect(result.current.deckSprites).toEqual(versionSprites);
  });

  it("一覧 API がバージョンを付けられなかったカードが並んでも、取得は1本を分け合う", async () => {
    fetchMock.mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => ({ id: url.split("/").pop(), pokemon_sprites: versionSprites }),
    }));

    const first = renderCard(makeRecord("r1"));
    const second = renderCard(makeRecord("r2"));

    await waitFor(() => expect(first.result.current.deckSprites).toEqual(versionSprites));
    await waitFor(() => expect(second.result.current.deckSprites).toEqual(versionSprites));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/deckcodes/dc1");
  });
});

/*
 * 記録一覧は、一度開いたタブ(すべて・公式イベント・Tonamel・自由形式)を隠したまま残す。同じ記録の
 * カードがタブごとに別々に居るので、片方の記録モーダルで変えた・消したら、もう片方へも行き渡らせる。
 * 行き渡らないと、古いカードから別の項目を変えたときに、先の変更がサーバでも元に戻る
 * (記録の更新は全項目を手元の記録から送り直す)。
 */
describe("useRecordCard の同じ記録のカードどうしの追随", () => {
  it("片方のカードで記録を変えたら、同じ記録のもう片方のカードも変わる", () => {
    const first = renderCard(makeRecord("r1", versionSprites));
    const second = renderCard(makeRecord("r1", versionSprites));
    const other = renderCard(makeRecord("r2", versionSprites));

    const changed = { ...first.result.current.record!, ignore_stats_flg: true };
    act(() => first.result.current.setRecord(changed));

    expect(second.result.current.record).toBe(changed);
    // 別の記録のカードは変わらない
    expect(other.result.current.record?.id).toBe("r2");
    expect(other.result.current.record).not.toBe(changed);
  });

  it("片方のカードで記録を消したら、もう片方のカードからも消える", () => {
    const first = renderCard(makeRecord("r1", versionSprites));
    const second = renderCard(makeRecord("r1", versionSprites));

    act(() => first.result.current.setRecord(null));

    expect(second.result.current.record).toBeNull();
  });

  it("受け取ったカードから続けて変えても、最初のカードへ戻ってくる(行き来で止まらない)", () => {
    const first = renderCard(makeRecord("r1", versionSprites));
    const second = renderCard(makeRecord("r1", versionSprites));

    const flagged = { ...first.result.current.record!, ignore_stats_flg: true };
    act(() => first.result.current.setRecord(flagged));

    const tagged = { ...second.result.current.record!, tags: [{ id: "t1" }] } as typeof flagged;
    act(() => second.result.current.setRecord(tagged));

    expect(first.result.current.record).toBe(tagged);
    // 先に変えた項目を持ったまま
    expect(first.result.current.record?.ignore_stats_flg).toBe(true);
  });

  it("一覧の取り直しで入った記録は、ほかのカードへ配らない", () => {
    const edited = makeRecord("r1", versionSprites);
    const stale = makeRecord("r1", versionSprites);
    const first = renderCard(edited);
    const second = renderHook(
      ({ recordData }) => useRecordCard({ recordData, eventLoading: false }),
      { initialProps: { recordData: stale } },
    );

    const changed = { ...first.result.current.record!, ignore_stats_flg: true };
    act(() => first.result.current.setRecord(changed));
    expect(second.result.current.record).toBe(changed);

    // 2枚目のタブだけ、変える前に始めていた一覧の取得が返ってきた
    const refetched = makeRecord("r1", versionSprites);
    second.rerender({ recordData: refetched });

    expect(second.result.current.record).toBe(refetched.data);
    // 1枚目のカードは、自分で変えた記録のまま(古い取得の結果で巻き戻さない)
    expect(first.result.current.record).toBe(changed);
  });
});
