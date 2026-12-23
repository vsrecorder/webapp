import { DeckData, isFavoritedDeck } from "@app/types/deck";
import { KizunaDeckType } from "@app/types/kizuna";
import { PartnerDeckType } from "@app/types/partner_deck";

/*
 * ユーザ情報パネルに出す「相棒デッキ」を選ぶ。
 *
 *   1. お気に入りに指定したデッキがあれば、それ
 *   2. 無ければ、きずなLv.が最も高いデッキ
 *
 * バトルレポートの相棒デッキ(その期間に最も多く使ったデッキ)とは決め方が違う。あちらは期間の
 * まとめで、こちらは「いまの自分の一組」を見せるもの。期間で切らないので、パネルの年月を
 * 切り替えても変わらず、当月にまだ対戦が無くても出る。
 *
 * decks には利用中のデッキだけを渡すこと(GET /decks/all はアーカイブ済みを含まない)。
 * きずなの API はアーカイブ済みのデッキも返すが、引退したデッキは相棒として出さない。
 *
 * 戻り値:
 *   null      … 利用中のデッキが無い(取れた上で「無い」)
 *   undefined … 決められない(お気に入りが無く、きずなも取れていない)。適当なデッキを
 *               相棒と言い切らず、呼び出し側が取り直すか、何も出さない
 */
export function pickPartnerDeck(
  decks: DeckData[],
  kizunaDecks: KizunaDeckType[] | null | undefined,
): PartnerDeckType | null | undefined {
  if (decks.length === 0) return null;

  const levels = kizunaDecks
    ? new Map(kizunaDecks.map((deck) => [deck.deck_id, deck.level]))
    : null;

  const favorite = decks.find(isFavoritedDeck);
  if (favorite) return toPartnerDeck(favorite, levels?.get(favorite.id) ?? null);

  if (!levels) return undefined;

  // 同点なら一覧の先頭側(新しく登録したデッキ)を残す
  let top = decks[0];
  for (const deck of decks) {
    if ((levels.get(deck.id) ?? 0) > (levels.get(top.id) ?? 0)) top = deck;
  }

  return toPartnerDeck(top, levels.get(top.id) ?? null);
}

function toPartnerDeck(deck: DeckData, level: number | null): PartnerDeckType {
  return {
    id: deck.id,
    name: deck.name,
    pokemon_sprites: deck.pokemon_sprites ?? [],
    level,
    favorited: isFavoritedDeck(deck),
  };
}
