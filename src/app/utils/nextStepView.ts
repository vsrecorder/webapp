import { LabArchetypeType, NextStepDeckType } from "@app/types/next_step";
import { MatchPokemonSpriteType } from "@app/types/pokemon_sprite";
import { RecordGetByIdResponseType } from "@app/types/record";
import { WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";
import { isZeroDate } from "@app/utils/date";
import { findDeckPosition } from "@app/utils/deckEnv";
import {
  NextStepSummary,
  envRankLabel,
  findLabArchetype,
  usageRateLabel,
} from "@app/utils/nextStep";
import { vslabArchetypePageUrl } from "@app/utils/similarDecks";
import { sortedSprites } from "@app/utils/spriteSlot";
import { isInCurrentWeekJST, lastWeekValue, weekValueOfJSTDate } from "@app/utils/week";

/*
 * 「次に向けて」のカードに出すものを、描くだけの形にまとめたもの。
 *
 * カードの高さは中身(相手の数・名前の長さ・順位の有無・書いた文)で変わる。実体と骨格で
 * 同じものを使い、同じ折り返しにする。サーバからも骨格の手がかりとして渡すので、
 * バトラボの種類の一覧や使用率の全体のような大きいものは持たせない。
 */
export type NextStepOpponentView = {
  key: string;
  name: string;
  sprites: MatchPokemonSpriteType[];
  // 環境での順位と使用率。上位でない・分からないときは null
  env: { rank: string; usage: string } | null;
  // 入賞デッキ(バトラボの種類のページ)。当てられなければ null
  labUrl: string | null;
};

export type NextStepView = {
  opponents: NextStepOpponentView[];
  // 使用デッキ。未登録なら null
  deck: NextStepDeckType | null;
  // もう書いてある「次に試すこと」。無ければ null
  nextTry: string | null;
  // 「次に試すこと」を書きに行く対戦。無ければ null
  lastLostMatchId: string | null;
};

export function nextStepView({
  summary,
  deck,
  archetypes,
  envStat,
}: {
  summary: NextStepSummary;
  deck: NextStepDeckType | null;
  archetypes: readonly LabArchetypeType[];
  // 記録の週の対戦環境。取得前・失敗は undefined(順位を添えないだけ)
  envStat: WeeklyDeckUsageStatType | undefined;
}): NextStepView {
  return {
    opponents: summary.opponents.map(({ key, name, sprites }) => {
      const ids = sortedSprites(sprites)
        .slice(0, 2)
        .map((sprite) => sprite.id);
      const position = envStat && ids.length > 0 ? findDeckPosition(envStat, ids) : null;
      const rankLabel = envRankLabel(position?.rank);
      const lab = findLabArchetype(archetypes, { name, sprites });

      return {
        key,
        name,
        sprites,
        // 順位と使用率は別々に持つ(幅が足りないとき、その境目で折り返す)
        env:
          rankLabel && position
            ? { rank: rankLabel, usage: `(使用率 ${usageRateLabel(position.row.usage_rate)})` }
            : null,
        labUrl: lab ? vslabArchetypePageUrl(lab.archetype.id, null, lab.variantId) : null,
      };
    }),
    deck,
    nextTry: summary.nextTry,
    lastLostMatchId: summary.lastLostMatchId,
  };
}

// 順位を引くか。スプライトの付いた相手が1つも無ければ、使用率を取っても使わない
export function needsNextStepEnv(summary: Pick<NextStepSummary, "opponents">): boolean {
  return summary.opponents.some((opponent) => opponent.sprites.length > 0);
}

/*
 * 環境データの参照週。対戦の詳細(DisplayMatchDetailModal)と同じで、記録の開催日が属する週。
 * 今週の記録は集計が途中なので先週で代用する。
 */
export function nextStepEnvWeek(
  record: Pick<RecordGetByIdResponseType, "event_date" | "created_at">,
): string {
  const eventDate = !isZeroDate(record.event_date) ? record.event_date : record.created_at;
  if (!eventDate || isInCurrentWeekJST(eventDate)) return lastWeekValue();

  return weekValueOfJSTDate(eventDate) || lastWeekValue();
}
