// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  forgetRecordNextGymCards,
  recordShape,
  recordSkeletonHint,
  rememberRecordIfUnknown,
  rememberRecordMatchCount,
  rememberRecordNextCard,
  rememberRecordShape,
} from "@app/utils/recordSkeletonHint";
import { TagType } from "@app/types/tag";

const base = {
  deck_id: "",
  ignore_stats_flg: false,
  official_event_id: 0,
  tonamel_event_id: "",
  regulation_id: 1,
  tags: [],
};
const tag = { id: "t1", name: "調整中", preset_flg: false } as TagType;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("recordShape", () => {
  it("使用デッキ・集計対象外・タグを、記録のとおりに返す", () => {
    expect(recordShape(base)).toEqual({
      hasDeck: false,
      ignoreStats: false,
      eventKind: "unofficial",
      showsRegulation: false,
      tags: [],
    });
    expect(
      recordShape({ ...base, deck_id: "d1", ignore_stats_flg: true, tags: [tag] }),
    ).toMatchObject({ hasDeck: true, ignoreStats: true, tags: [tag] });
  });

  it("イベントの種別を見分ける", () => {
    expect(recordShape({ ...base, official_event_id: 7 }).eventKind).toBe("official");
    expect(recordShape({ ...base, tonamel_event_id: "abc" }).eventKind).toBe("tonamel");
  });

  it("レギュレーションの行は、スタンダード以外のときだけ出る", () => {
    expect(recordShape({ ...base, regulation_id: 2 }).showsRegulation).toBe(true);
    expect(recordShape({ ...base, regulation_id: 0 }).showsRegulation).toBe(false);
  });
});

// 覚えた内容はテストをまたいで残るので、記録IDをテストごとに変える
describe("recordSkeletonHint", () => {
  it("覚えていない記録は空を返す", () => {
    expect(recordSkeletonHint("unknown")).toEqual({});
    expect(recordSkeletonHint(undefined)).toEqual({});
  });

  it("最後に覚えた記録の形を返し、対戦の件数は残す", () => {
    rememberRecordMatchCount("record-1", 0);
    rememberRecordShape({ ...base, id: "record-1", tags: [tag] });
    expect(recordSkeletonHint("record-1")).toMatchObject({
      hasDeck: false,
      matchCount: 0,
      tags: [tag],
    });
    expect(recordSkeletonHint("record-2")).toEqual({});

    rememberRecordShape({ ...base, id: "record-1", deck_id: "deck-1" });
    expect(recordSkeletonHint("record-1")).toMatchObject({
      hasDeck: true,
      matchCount: 0,
      tags: [],
    });
  });

  it("サーバでは利用者どうしで混ざるので覚えない", () => {
    vi.stubGlobal("window", undefined);
    rememberRecordShape({ ...base, id: "record-3" });
    rememberRecordMatchCount("record-3", 1);
    rememberRecordIfUnknown("record-3", { hasDeck: true });
    expect(recordSkeletonHint("record-3")).toEqual({});
  });

  it("rememberRecordIfUnknown は、覚えていないことだけを覚える", () => {
    rememberRecordIfUnknown("record-5", { hasDeck: false, matchCount: 2 });
    rememberRecordIfUnknown("record-5", { hasDeck: true, matchCount: 5, ignoreStats: true });
    expect(recordSkeletonHint("record-5")).toEqual({
      hasDeck: false,
      matchCount: 2,
      ignoreStats: true,
    });

    // 分からないこと(undefined)は覚えない。0件は「分かっている」
    rememberRecordIfUnknown("record-6", { hasDeck: undefined, matchCount: undefined });
    expect(recordSkeletonHint("record-6")).toEqual({});
    rememberRecordIfUnknown("record-6", { hasDeck: false, matchCount: 0 });
    expect(recordSkeletonHint("record-6")).toEqual({ hasDeck: false, matchCount: 0 });
  });
});

describe("対戦の下に出る案内の手がかり", () => {
  afterEach(() => {
    document.cookie = "nextGymPromptDismissed=; max-age=0; path=/";
  });

  it("「次はどこで対戦する？」は、覚えたあとに × で閉じたら置かない", () => {
    rememberRecordNextCard("g1", { kind: "gym" });
    expect(recordSkeletonHint("g1").nextCard).toEqual({ kind: "gym" });

    document.cookie = "nextGymPromptDismissed=g1; path=/";
    expect(recordSkeletonHint("g1").nextCard).toBeUndefined();
  });

  it("Myジムを登録したら、どの記録でも「知らない」に戻す。ほかの手がかりは残す", () => {
    const step = {
      kind: "step" as const,
      view: { opponents: [], deck: null, nextTry: null, lastLostMatchId: "m1" },
    };
    rememberRecordNextCard("g2", { kind: "gym" });
    rememberRecordMatchCount("g2", 3);
    rememberRecordNextCard("s1", step);

    forgetRecordNextGymCards();

    expect(recordSkeletonHint("g2")).toEqual({ nextCard: undefined, matchCount: 3 });
    expect(recordSkeletonHint("s1").nextCard).toEqual(step);
  });
});
