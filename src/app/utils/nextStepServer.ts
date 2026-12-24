import { DeckGetByIdResponseType } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";
import { NextStepDeckType } from "@app/types/next_step";
import { RecordGetByIdResponseType } from "@app/types/record";
import { isZeroDate } from "@app/utils/date";
import { resolveVersionSprites } from "@app/utils/deckSprite";
import { fetchUpstream, upstreamUrl } from "@app/utils/upstream";

export type NextStepUsedDeck =
  // アーカイブ済み。カードごと出さない
  | { archived: true }
  // 未登録・削除済み・取得の失敗は deck が null(②を出さないだけで、カードは出す)
  | { archived: false; deck: NextStepDeckType | null };

// 「次に向けて」の②に出す使用デッキ。カードを出してよいかもここで分かる
export async function getNextStepDeck(
  headers: HeadersInit,
  record: Pick<RecordGetByIdResponseType, "deck_id" | "deck_code_id">,
): Promise<NextStepUsedDeck> {
  if (!record.deck_id) return { archived: false, deck: null };

  const [deck, deckCode] = await Promise.all([
    fetchUpstream<DeckGetByIdResponseType>(upstreamUrl`/api/v1beta/decks/${record.deck_id}`, {
      method: "GET",
      headers,
    }).catch(() => null),
    record.deck_code_id
      ? fetchUpstream<DeckCodeType>(upstreamUrl`/api/v1beta/deckcodes/${record.deck_code_id}`, {
          method: "GET",
          headers,
        }).catch(() => null)
      : null,
  ]);

  if (!deck) return { archived: false, deck: null };

  // archived_at がゼロ値(年が1)なら未アーカイブ
  if (!isZeroDate(deck.archived_at)) return { archived: true };

  return {
    archived: false,
    deck: {
      name: deck.name,
      pokemon_sprites: resolveVersionSprites(deck.pokemon_sprites, deckCode?.pokemon_sprites),
      code: deckCode?.code || null,
    },
  };
}
