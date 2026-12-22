import { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";

/*
 * バトラボ(vslab)のデッキ種類の一覧から、負けた相手のデッキと突き合わせるのに要る項目だけを
 * 抜いたもの(GET /api/archetypes/catalog)。スプライトは図鑑 ID("0887" の形)に戻してある。
 */
export type LabArchetypeType = {
  id: string;
  name: string;
  sprites: string[];
  variants: { id: string; sprites: string[] }[];
};

// 「次に向けて」の②に出す、この記録の使用デッキ
export type NextStepDeckType = {
  name: string;
  pokemon_sprites: DeckPokemonSpriteType[];
  // 入賞デッキと比べるのに使うデッキコード。バージョンが無い・コードが空なら null(②は出さない)
  code: string | null;
};

/*
 * 記録の詳細画面に「次に向けて」のカードを出すかと、その材料
 * (GET /api/users/next_step。SECOND_WEEK_PLAN.md §6.5 案8)。
 *
 * 負けた相手・次に試すことは画面が持っている対戦一覧から組み立てるので、ここには入れない
 * (対戦を足したり直したりした結果が、取り直さずにカードへ反映される)。
 */
export type NextStepResponseType =
  | { show: false }
  | {
      show: true;
      record_id: string;
      // 使用デッキ。未登録・取れなかったときは null
      deck: NextStepDeckType | null;
      // バトラボのデッキ種類。取れなかったときは空(入賞デッキへのリンクを出さないだけ)
      archetypes: LabArchetypeType[];
    };
