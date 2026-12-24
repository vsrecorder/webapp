import { describe, expect, it } from "vitest";

import { DeckDetailInitialDataType } from "@app/types/deck";
import { deckSkeletonHint } from "@app/utils/deckSkeletonHint";

const ZERO_DATE = "0001-01-01T00:00:00Z";

function initial(overrides: Record<string, unknown> = {}): DeckDetailInitialDataType {
  return {
    renderId: "r1",
    deckUnavailable: false,
    deck: {
      id: "d1",
      created_at: "2026-12-01T00:00:00Z",
      archived_at: ZERO_DATE,
      latest_deck_code: { id: "c1", code: "AbCdEf-123456-GhIjKl" },
    },
    kizuna: { decks: [{ deck_id: "d1", level: 42, metrics: [] }] },
    usage: { decks: [{ deck_id: "d1", count: 3 }] },
    env: { week: "2026-12-14", spriteKey: "0887", winRate: 0.5 },
    ...overrides,
  } as unknown as DeckDetailInitialDataType;
}

describe("deckSkeletonHint", () => {
  it("骨格の形を決めるものだけを、このデッキのぶん抜き出す", () => {
    expect(deckSkeletonHint("d1", initial())).toEqual({
      createdAt: "2026-12-01T00:00:00Z",
      isArchived: false,
      hasDeckCode: true,
      usage: { deck_id: "d1", count: 3 },
      kizunaLevel: 42,
      envWinRate: 0.5,
    });
  });

  it("取れたうえで無いものは null にする", () => {
    const hint = deckSkeletonHint(
      "d1",
      initial({
        deck: { id: "d1", created_at: "", archived_at: "2026-12-02T00:00:00Z" },
        kizuna: { decks: [] },
        usage: { decks: [{ deck_id: "other", count: 3 }] },
        env: { week: "2026-12-14", spriteKey: "", winRate: null },
      }),
    );

    expect(hint).toMatchObject({
      isArchived: true,
      hasDeckCode: false,
      usage: null,
      kizunaLevel: null,
      envWinRate: null,
    });
  });

  it("取れなかったものは undefined(分からない)にし、「無い」とは言わない", () => {
    const hint = deckSkeletonHint("d1", initial({ kizuna: null, usage: null, env: null }));

    expect(hint.usage).toBeUndefined();
    expect(hint.kizunaLevel).toBeUndefined();
    expect(hint.envWinRate).toBeUndefined();
  });

  it("デッキ本体が取れなければ(見せられないデッキを含む)何も渡さない", () => {
    expect(deckSkeletonHint("d1", initial({ deck: null }))).toEqual({});
  });
});

describe("deckSkeletonHint: 最新のバージョンの欄", () => {
  const codes = (...ids: string[]) => ids.map((id) => ({ id, code: `code-${id}` }));
  const deck = (latest: Record<string, unknown>) => ({
    id: "d1",
    created_at: "",
    archived_at: ZERO_DATE,
    latest_deck_code: { code: "x", ...latest },
  });

  it("メモ・タグと、1つ前のバージョンの番号を渡す", () => {
    const tags = [{ id: "t1", name: "調整中" }];
    const hint = deckSkeletonHint(
      "d1",
      initial({ deck: deck({ id: "c3", memo: "2枚入れ替え", tags }), deckcodes: codes("c3", "c2", "c1") }),
    );

    expect(hint).toMatchObject({ versionMemo: "2枚入れ替え", versionTags: tags, previousVersionNo: 2 });
  });

  it("最初のバージョンしか無い・1つ前にデッキコードが無いなら null", () => {
    const only = initial({ deck: deck({ id: "c1" }), deckcodes: codes("c1") });
    expect(deckSkeletonHint("d1", only).previousVersionNo).toBeNull();

    const blank = initial({
      deck: deck({ id: "c2" }),
      deckcodes: [{ id: "c2", code: "x" }, { id: "c1", code: "" }],
    });
    expect(deckSkeletonHint("d1", blank).previousVersionNo).toBeNull();
  });

  it("一覧が取れなければ undefined(分からない)にする", () => {
    const hint = deckSkeletonHint("d1", initial({ deckcodes: null }));
    expect(hint.previousVersionNo).toBeUndefined();
  });
});
