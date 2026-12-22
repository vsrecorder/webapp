/*
 * 対戦メモの「次に試すこと：」の行(GET /api/matches/next_tries)。
 * 上流は直近30日の自分の対戦から、新しい順に返す。
 */
export type MatchNextTryType = {
  match_id: string;
  record_id: string;
  // 記録に使用デッキが無ければ空文字
  deck_id: string;
  // 記録の開催日 "YYYY-MM-DD"
  event_date: string;
  opponents_deck_info: string;
  victory_flg: boolean;
  draw_flg: boolean;
  // 相手のデッキのスプライト(付けていなければ空)。対戦の応答と同じ形
  pokemon_sprites: { id: string; position?: number }[];
  // 「次に試すこと：」のあとに書いた内容
  text: string;
};

export type MatchNextTriesGetResponseType = {
  next_tries: MatchNextTryType[];
};

/*
 * 応答の形を確かめて取り出す。形が違えば null(表示しない)。
 * 画面の脇に出す補助の情報なので、壊れた応答で画面ごと落とさない。
 */
export function parseMatchNextTries(json: unknown): MatchNextTryType[] | null {
  if (typeof json !== "object" || json === null) return null;
  const list = (json as { next_tries?: unknown }).next_tries;
  if (!Array.isArray(list)) return null;

  const ret: MatchNextTryType[] = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) return null;
    const v = item as Record<string, unknown>;
    if (
      typeof v.match_id !== "string" ||
      typeof v.record_id !== "string" ||
      typeof v.text !== "string" ||
      typeof v.event_date !== "string"
    ) {
      return null;
    }
    // スプライトは添え物なので、形の違うものは捨てて行は残す
    const sprites = Array.isArray(v.pokemon_sprites)
      ? v.pokemon_sprites.flatMap((sp: unknown) => {
          if (typeof sp !== "object" || sp === null) return [];
          const { id, position } = sp as { id?: unknown; position?: unknown };
          if (typeof id !== "string" || id === "") return [];
          return [typeof position === "number" ? { id, position } : { id }];
        })
      : [];
    ret.push({
      match_id: v.match_id,
      record_id: v.record_id,
      deck_id: typeof v.deck_id === "string" ? v.deck_id : "",
      event_date: v.event_date,
      opponents_deck_info: typeof v.opponents_deck_info === "string" ? v.opponents_deck_info : "",
      victory_flg: v.victory_flg === true,
      draw_flg: v.draw_flg === true,
      pokemon_sprites: sprites,
      text: v.text,
    });
  }
  return ret;
}
