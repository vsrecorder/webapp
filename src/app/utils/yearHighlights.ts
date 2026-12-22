import { RecordType } from "@app/types/record";
import { MatchSummaryType } from "@app/types/match";
import { TagType } from "@app/types/tag";
import type { EventStampKind } from "@app/utils/eventStamps";
import { resolveRecordEventType, type RecordEventType } from "@app/utils/recordListPage";
import { toJSTDateString } from "@app/utils/date";

/*
 * 年のバトルレポートの「思い出の大会」を選ぶ。
 *
 * その年の記録を「舞台の格」と「結果」で点数にして、上から3件を出す。
 *   - 舞台の格: 大型大会の本戦 > シティリーグ > トレーナーズリーグ > そのほか
 *     (大会スタンプと同じ考え方。回数の多いジムバトルより、1回のシティリーグを前に出す)
 *   - 結果: 記録に付けた大会順位のタグ(優勝・ベスト4…)と、勝ち数
 *
 * 大会の種類を知るには公式イベントを1つずつ引く必要があるので、2段に分ける。
 *   1. 記録と対戦の集計だけで候補を絞る(pickEventCandidates)
 *   2. 候補のイベントを引いてから、格を足して順位を決める(rankMemorableEvents)
 * 1 で格の高い大会を落とさないよう、大型大会・シティリーグの記録は呼び出し側が
 * 種別で絞った一覧から ID を渡し(starRecordIds)、対戦数が少なくても候補に残す。
 */

// 大型大会・シティリーグの公式イベントの種別(official_events.type_id)。
// 種別 1 には教室やジャッジ募集も入っているが、本戦かどうかはイベントを引いてから決める
export const STAR_OFFICIAL_TYPE_IDS = [1, 2];

// 出す件数
export const MEMORABLE_EVENT_LIMIT = 3;

// イベントを引く候補の上限(1件ごとに上流を1回呼ぶ)
export const EVENT_CANDIDATE_LIMIT = 24;

// 大会順位のタグの点。並びはプリセットの順(優勝・準優勝・ベスト4・ベスト8・ベスト16・ベスト32)
const PLACEMENT_SCORES = [150, 120, 100, 80, 60, 40];
// プリセットが増えて上の表に無い順位が来たときの点
const PLACEMENT_FALLBACK_SCORE = 30;

// 舞台の格の点。ここに無い種類は 0
const KIND_SCORES: Partial<Record<EventStampKind, number>> = {
  pjcs: 300,
  championsleague: 300,
  scramble: 300,
  city: 200,
  trainers: 60,
};

export type YearEventCandidate = {
  recordId: string;
  // 開催日(JST の暦日)
  eventDate: string;
  eventType: RecordEventType;
  officialEventId: number;
  tonamelEventId: string;
  unofficialEventId: string;
  wins: number;
  losses: number;
  draws: number;
  total: number;
  // 大会順位のタグ(プリセットの並びでの位置。0 が優勝)。付いていなければ null
  placementRank: number | null;
  placement: Pick<TagType, "name" | "color" | "text_color"> | null;
};

// 記録に付いている大会順位のタグのうち、いちばん上の順位のもの
function bestPlacement(
  tags: TagType[] | undefined,
  placementTagIds: string[],
): { rank: number; tag: TagType } | null {
  let best: { rank: number; tag: TagType } | null = null;
  for (const tag of tags ?? []) {
    const rank = placementTagIds.indexOf(tag.id);
    if (rank < 0) continue;
    if (!best || rank < best.rank) best = { rank, tag };
  }
  return best;
}

function placementScore(rank: number | null): number {
  if (rank === null) return 0;
  return PLACEMENT_SCORES[rank] ?? PLACEMENT_FALLBACK_SCORE;
}

// 結果の点(順位のタグと勝敗)。格を足す前の、候補を絞る段でも使う
function resultScore(candidate: YearEventCandidate): number {
  return placementScore(candidate.placementRank) + candidate.wins * 4 - candidate.losses;
}

/*
 * その年の記録から、思い出の大会の候補を作る。
 *
 * 集計対象外にした記録と、対戦が1つも無い記録は外す(年の戦績に入っていない記録を
 * 「思い出の大会」にだけ出すと、ほかのカードの数字と食い違う)。イベントに紐づかない記録も外す。
 * placementTagIds は大会順位のプリセットの ID を、優勝から順に並べたもの。
 */
// 公式結果から分かった順位と、その見た目(大会順位のタグと同じ名前・配色)
export type OfficialEventPlacement = Pick<TagType, "name" | "color" | "text_color"> & {
  // 大会順位のプリセットの並びでの位置(0 が優勝)
  rank: number;
};

export type PickEventCandidatesOptions = {
  // 大型大会・シティリーグの種別の記録の ID(分からなければ空)
  starRecordIds?: ReadonlySet<string>;
  // 連携したプレイヤーIDのシティリーグ公式結果から分かった順位。鍵は公式イベントの ID。
  // 記録にタグが付いていなくても順位を出せ、タグと食い違うときは公式結果を使う
  officialPlacements?: ReadonlyMap<number, OfficialEventPlacement>;
  limit?: number;
};

export function pickEventCandidates(
  records: RecordType[],
  summaries: ReadonlyMap<string, MatchSummaryType>,
  placementTagIds: string[],
  {
    starRecordIds = new Set(),
    officialPlacements = new Map(),
    limit = EVENT_CANDIDATE_LIMIT,
  }: PickEventCandidatesOptions = {},
): YearEventCandidate[] {
  const candidates: YearEventCandidate[] = [];

  for (const { data } of records) {
    if (data.ignore_stats_flg) continue;
    const eventType = resolveRecordEventType(data);
    if (!eventType) continue;
    const summary = summaries.get(data.id);
    if (!summary || summary.total <= 0) continue;

    const tagged = bestPlacement(data.tags, placementTagIds);
    const official =
      eventType === "official" ? officialPlacements.get(data.official_event_id) : undefined;
    const placement = official
      ? { rank: official.rank, tag: official }
      : tagged;
    candidates.push({
      recordId: data.id,
      eventDate: data.event_date ? toJSTDateString(data.event_date) : "",
      eventType,
      officialEventId: data.official_event_id,
      tonamelEventId: data.tonamel_event_id,
      unofficialEventId: data.unofficial_event_id,
      wins: summary.wins,
      losses: summary.losses,
      draws: summary.draws,
      total: summary.total,
      placementRank: placement?.rank ?? null,
      placement: placement
        ? {
            name: placement.tag.name,
            color: placement.tag.color,
            text_color: placement.tag.text_color,
          }
        : null,
    });
  }

  // 格の高い種別の記録と、順位のタグが付いた記録を先に(どちらも最後の順位で上に来うる)。
  // あとは対戦数の多い順・勝ちの多い順・新しい順
  const isPriority = (candidate: YearEventCandidate) =>
    candidate.placementRank !== null || starRecordIds.has(candidate.recordId);

  return candidates
    .sort((a, b) => {
      const placed = Number(isPriority(b)) - Number(isPriority(a));
      if (placed !== 0) return placed;
      if (a.total !== b.total) return b.total - a.total;
      if (a.wins !== b.wins) return b.wins - a.wins;
      return b.eventDate.localeCompare(a.eventDate);
    })
    .slice(0, limit);
}

// イベントを引いたあとの候補。kind は公式イベントの種類(Tonamel・自由形式はそのまま)
export type ResolvedYearEvent = YearEventCandidate & {
  kind: EventStampKind;
};

export function memorableEventScore(event: ResolvedYearEvent): number {
  return (KIND_SCORES[event.kind] ?? 0) + resultScore(event);
}

// 同じ大会の記録を見分ける鍵
function eventKey(event: YearEventCandidate): string {
  switch (event.eventType) {
    case "official":
      return `official:${event.officialEventId}`;
    case "tonamel":
      return `tonamel:${event.tonamelEventId}`;
    case "unofficial":
      return `unofficial:${event.unofficialEventId}`;
  }
}

/*
 * 点の高い順に並べて上から limit 件。同点なら新しい大会を前にする。
 *
 * 同じ大会の記録が2つあるとき(予選と本戦を分けて記録した、など)は、点の高いほうだけを残す。
 * 公式結果の順位は大会に付くので両方の記録に付き、畳まないと同じ大会が3枠のうち2枠を取る。
 */
export function rankMemorableEvents<T extends ResolvedYearEvent>(
  events: T[],
  limit: number = MEMORABLE_EVENT_LIMIT,
): T[] {
  const sorted = [...events].sort((a, b) => {
    const diff = memorableEventScore(b) - memorableEventScore(a);
    if (diff !== 0) return diff;
    return b.eventDate.localeCompare(a.eventDate);
  });

  const seen = new Set<string>();
  const picked: T[] = [];
  for (const event of sorted) {
    const key = eventKey(event);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(event);
    if (picked.length >= limit) break;
  }
  return picked;
}
