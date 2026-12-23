import { describe, expect, it } from "vitest";

import { DeckData } from "@app/types/deck";
import { KizunaDeckType } from "@app/types/kizuna";
import { pickPartnerDeck } from "@app/utils/partnerDeck";

const NOT_FAVORITED = "0001-01-01T00:00:00Z";

function deck(id: string, favoritedAt = NOT_FAVORITED): DeckData {
  return {
    id,
    name: `デッキ${id}`,
    favorited_at: favoritedAt,
    pokemon_sprites: [{ id: "0006", position: 1 }],
  } as unknown as DeckData;
}

function kizuna(levels: Record<string, number>): KizunaDeckType[] {
  return Object.entries(levels).map(([deck_id, level]) => ({ deck_id, level, metrics: [] }));
}

describe("pickPartnerDeck", () => {
  it("お気に入りのデッキがあれば、きずなLv.がもっと高いデッキがあってもそれを選ぶ", () => {
    const partner = pickPartnerDeck(
      [deck("a", "2026-12-01T10:00:00+09:00"), deck("b")],
      kizuna({ a: 20, b: 180 }),
    );

    expect(partner).toEqual({
      id: "a",
      name: "デッキa",
      pokemon_sprites: [{ id: "0006", position: 1 }],
      level: 20,
      favorited: true,
    });
  });

  it("お気に入りが無ければ、きずなLv.が最も高いデッキを選ぶ", () => {
    const partner = pickPartnerDeck(
      [deck("a"), deck("b"), deck("c")],
      kizuna({ a: 20, b: 180, c: 90 }),
    );

    expect(partner?.id).toBe("b");
    expect(partner?.level).toBe(180);
    expect(partner?.favorited).toBe(false);
  });

  it("きずなLv.が同じなら、一覧の先頭側のデッキを選ぶ", () => {
    const partner = pickPartnerDeck([deck("a"), deck("b")], kizuna({ a: 60, b: 60 }));

    expect(partner?.id).toBe("a");
  });

  it("利用中の一覧に無いデッキ(アーカイブ済み)は、きずなLv.が高くても選ばない", () => {
    const partner = pickPartnerDeck([deck("a")], kizuna({ a: 10, archived: 200 }));

    expect(partner?.id).toBe("a");
  });

  it("利用中のデッキが無ければ null", () => {
    expect(pickPartnerDeck([], kizuna({ archived: 200 }))).toBeNull();
    expect(pickPartnerDeck([], null)).toBeNull();
  });

  it("きずなが取れなくても、お気に入りなら灯火なし(level が null)で返す", () => {
    const partner = pickPartnerDeck([deck("a"), deck("b", "2026-12-01T10:00:00+09:00")], null);

    expect(partner?.id).toBe("b");
    expect(partner?.level).toBeNull();
  });

  it("お気に入りが無く、きずなも取れなければ決めない(undefined)", () => {
    expect(pickPartnerDeck([deck("a")], null)).toBeUndefined();
  });
});
