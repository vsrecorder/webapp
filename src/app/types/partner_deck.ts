import { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";

// ユーザ情報パネルに出す相棒デッキ(選び方は utils/partnerDeck)
export type PartnerDeckType = {
  id: string;
  name: string;
  pokemon_sprites: DeckPokemonSpriteType[];
  // きずなLv.(0〜255)。取れなかったときは null(灯火も揺れも出さず、素のスプライトで見せる)
  level: number | null;
  // お気に入りに指定したデッキか(デッキ一覧と同じ琥珀色の枠を付ける)
  favorited: boolean;
};
