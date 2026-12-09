import { MatchPokemonSpriteType } from "@app/types/pokemon_sprite";

// 対戦1件の勝敗。seq は集計対象の対戦を古い順に並べた通し番号で、同じ応答の中なら行をまたいで比べられる
export type OpponentDeckMatchResultType = {
  seq: number;
  result: "win" | "loss" | "draw";
};

export type OpponentDeckUsageItemType = {
  deck_info: string;
  count: number;
  usage_rate: number;
  wins: number;
  losses: number;
  win_rate: number;
  pokemon_sprites: MatchPokemonSpriteType[];
  // with_match_results=true で取ったときだけ上流が付ける(古い上流は付けない)
  match_results?: OpponentDeckMatchResultType[];
};

export type OpponentDeckUsageStatType = {
  user_id: string;
  year_month: string;
  environment_id: string;
  season: string;
  regulation_id: string;
  deck_id?: string;
  total_matches: number;
  decks: OpponentDeckUsageItemType[];
};
