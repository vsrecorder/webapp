import { MatchSummaryType } from "@app/types/match";
import { RecordType } from "@app/types/record";
import { TagType } from "@app/types/tag";
import { YearPlacementCountType, YearTrophiesType } from "@app/types/year_report";
import { resolveRecordEventType } from "@app/utils/recordListPage";

/*
 * 年のバトルレポートの「入賞のまとめ」(RecapTrophyCard)を数える。
 *
 * 入賞は2つの出どころから数える。
 *   1. 記録に付けた大会順位のタグ(優勝・準優勝・ベスト4…)
 *   2. 連携したプレイヤーIDの、シティリーグの公式結果(cityleague_results)
 * 2 は記録を付けていない大会の入賞も含む(公式結果のうちバトレコの記録と結び付くのは3割ほど。
 * 2026-12-23 の本番の集計)。同じ大会が両方にあるときは1回と数え、順位は公式結果を使う。
 *
 * 全勝した大会は、順位のタグが無くても数えられる「結果」。対戦の少ない記録を全勝と呼ばないよう、
 * PERFECT_EVENT_MIN_MATCHES 戦以上を全部勝った記録だけを数える。イベント(公式・Tonamel・自由形式)に
 * 紐づかないフレンド対戦の記録は、大会ではないので数えない。
 */

// 全勝と数える最低の対戦数
export const PERFECT_EVENT_MIN_MATCHES = 3;

export type PlacementStyle = Pick<TagType, "name" | "color" | "text_color">;

// 大会順位のプリセットが引けなかったときの控え。上流(db/schema.sql)のプリセットと同じ並び・配色
export const PLACEMENT_FALLBACK_STYLES: PlacementStyle[] = [
  { name: "🥇 優勝", color: "#FFB900", text_color: "#461901" },
  { name: "🥈 準優勝", color: "#D4D4D8", text_color: "#27272A" },
  { name: "🥉 ベスト4", color: "#FF8904", text_color: "#441306" },
  { name: "ベスト8", color: "#2B7FFF", text_color: "#FFFFFF" },
  { name: "ベスト16", color: "#00BC7D", text_color: "#FFFFFF" },
  { name: "ベスト32", color: "#8E51FF", text_color: "#FFFFFF" },
];

// 順位(プリセットの並びでの位置)の見た目。プリセットが引けていればそれを、無ければ控えを使う
export function placementStyle(rank: number, placementTags: TagType[] | null): PlacementStyle | null {
  const tag = placementTags?.[rank];
  if (tag) return { name: tag.name, color: tag.color, text_color: tag.text_color };
  return PLACEMENT_FALLBACK_STYLES[rank] ?? null;
}

/*
 * シティリーグの公式結果の順位を、大会順位のプリセットの位置に直す。
 * cityleague_results.rank は「その順位帯の先頭の順位」(ベスト8 なら 5、ベスト16 なら 9。
 * utils/cityleagueRank.ts)。帯の途中の値が来ても同じ帯に入れる。33位以下は入賞に数えない。
 */
export function cityleagueRankToPlacement(rank: number): number | null {
  if (!Number.isInteger(rank) || rank < 1) return null;
  if (rank === 1) return 0;
  if (rank === 2) return 1;
  if (rank <= 4) return 2;
  if (rank <= 8) return 3;
  if (rank <= 16) return 4;
  if (rank <= 32) return 5;
  return null;
}

// 公式結果から分かった入賞(その年のぶん)
export type OfficialPlacement = {
  officialEventId: number;
  // 大会順位のプリセットの並びでの位置(0 が優勝)
  rank: number;
};

/*
 * placementTags は大会順位のプリセット(優勝から順)。引けなかったら null(タグの入賞は数えられないが、
 * 公式結果と全勝は数える)。
 * 集計対象外にした記録は数えない(年の戦績に入っていない記録を、このカードにだけ出さない)。
 * 入賞も全勝も無ければ null。
 */
export function buildYearTrophies(
  records: RecordType[],
  summaries: ReadonlyMap<string, MatchSummaryType>,
  placementTags: TagType[] | null,
  officialPlacements: OfficialPlacement[],
): YearTrophiesType | null {
  const placementTagIds = (placementTags ?? []).map((tag) => tag.id);

  // 大会ごとのいちばん上の順位。同じ大会を2回数えないよう、大会を鍵にする
  const bestByEvent = new Map<string, number>();
  const keep = (key: string, rank: number) => {
    const current = bestByEvent.get(key);
    if (current === undefined || rank < current) bestByEvent.set(key, rank);
  };

  let perfectEvents = 0;

  for (const { data } of records) {
    if (data.ignore_stats_flg) continue;

    const eventType = resolveRecordEventType(data);

    // フレンド対戦の記録はイベントを持たない。大会ではないので全勝に数えない(思い出の大会と同じ扱い)
    const summary = summaries.get(data.id);
    if (
      eventType &&
      summary &&
      summary.total >= PERFECT_EVENT_MIN_MATCHES &&
      summary.wins === summary.total
    ) {
      perfectEvents++;
    }

    let rank: number | null = null;
    for (const tag of data.tags ?? []) {
      const index = placementTagIds.indexOf(tag.id);
      if (index >= 0 && (rank === null || index < rank)) rank = index;
    }
    if (rank === null) continue;

    const key =
      eventType === "official"
        ? `official:${data.official_event_id}`
        : eventType === "tonamel"
          ? `tonamel:${data.tonamel_event_id}`
          : eventType === "unofficial"
            ? `unofficial:${data.unofficial_event_id}`
            : `record:${data.id}`;
    keep(key, rank);
  }

  // 公式結果はタグより確かなので、同じ大会のタグの順位を上書きする
  const officialKeys = new Set<string>();
  for (const { officialEventId, rank } of officialPlacements) {
    const key = `official:${officialEventId}`;
    if (officialKeys.has(key)) {
      keep(key, rank);
    } else {
      officialKeys.add(key);
      bestByEvent.set(key, rank);
    }
  }

  const counts = new Map<number, number>();
  for (const rank of bestByEvent.values()) counts.set(rank, (counts.get(rank) ?? 0) + 1);

  const placements = [...counts.entries()]
    .sort(([a], [b]) => a - b)
    .flatMap(([rank, count]): YearPlacementCountType[] => {
      const style = placementStyle(rank, placementTags);
      return style ? [{ rank, ...style, count }] : [];
    });
  const total = placements.reduce((sum, placement) => sum + placement.count, 0);

  if (total === 0 && perfectEvents === 0) return null;

  return {
    placements,
    total,
    perfect_events: perfectEvents,
    official_cityleague: officialKeys.size,
  };
}
