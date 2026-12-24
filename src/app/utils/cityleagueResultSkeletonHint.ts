import { CityleagueResultType } from "@app/types/cityleague_result";
import { DeckArchetypeMap } from "@app/types/deck_archetype";
import {
  CityleagueDetailEntry,
  CityleagueDetailEvent,
  toCityleagueDetailEvent,
} from "@app/utils/cityleagueResultDetail";
import { deckDisplayName } from "@app/utils/deckArchetype";

/*
 * シティリーグ結果(個別)の骨格を実体に合わせるための手がかり。
 *
 * 大会によって、入賞の人数(4〜16名)・店舗名・デッキ名の長さが違い、ページの長さも情報カードの
 * 高さも変わる。何も知らないと「オープンリーグの16名」の形になり、シニア・ジュニアリーグでは
 * 実体に差し替わったときに入賞カードが100px前後ずれる。
 *
 * 分からない項目は undefined にする(骨格は既定の形の棒で描く)。
 */
export type CityleagueResultSkeletonHint = {
  event?: CityleagueDetailEvent;
  results?: CityleagueDetailEntry[];
  // デッキコード → 本文でのデッキの呼び名。載っていないものは「分からない」
  deckNames?: Record<string, string>;
};

// 一覧が落とした入賞(9位以下)のデッキコードの代わり。人数だけ分かっていて、中身は分からない
export const UNKNOWN_DECK_CODE = "?";

/*
 * 呼び名が決まっているデッキだけを抜き出す。
 *
 * 分類(バトラボ)の付いたデッキは分類名で呼ぶので、カード内訳を待たずに決まる。分類の無い
 * デッキは内訳から選んだ主なポケモンで呼ぶため、ここでは分からない。
 */
export function classifiedDeckNames(
  results: CityleagueDetailEntry[],
  archetypes: DeckArchetypeMap,
): Record<string, string> {
  const names: Record<string, string> = {};

  for (const { deck_code } of results) {
    const name = deckDisplayName(archetypes[deck_code], undefined);
    if (name) names[deck_code] = name;
  }

  return names;
}

const hintByEventId = new Map<number, CityleagueResultSkeletonHint>();

// サーバが作った手がかりを覚えている大会。入賞の全員と呼び名が入っているので、
// リンク元が覚えようとするもの(9位以下は人数だけ・分類の無いデッキの呼び名は無い)で上書きしない
const serverHintEventIds = new Set<number>();

/*
 * 一覧から個別ページへ進む直前に、一覧で分かっていることを覚えておく。読むのは loading.tsx。
 *
 * 見た目を寄せるためだけの手がかりなので、永続化はしない(画面を開いているあいだだけ)。
 * 読み込み直した直後は何も覚えていないので、サーバが取ったものを使う(CityleagueSkeletonHintProvider)。
 */
export function rememberCityleagueResult(
  event: Parameters<typeof toCityleagueDetailEvent>[0],
  result: CityleagueResultType,
  archetypes: DeckArchetypeMap = {},
): void {
  if (typeof window === "undefined") return;
  if (serverHintEventIds.has(result.official_event_id)) return;

  // 一覧の1ページ目は9位以下を落としている(cityleagueListServer)。人数だけ戻す
  const { count = 0, deck_code_count = 0 } = result.unlisted ?? {};
  const unlisted = Array.from({ length: count }, (_, index) => ({
    rank: 9,
    player_name: "",
    deck_code: index < deck_code_count ? UNKNOWN_DECK_CODE : "",
  }));

  hintByEventId.set(result.official_event_id, {
    event: toCityleagueDetailEvent(event),
    results: [...result.results, ...unlisted],
    deckNames: classifiedDeckNames(result.results, archetypes),
  });
}

// 大会のことだけが分かっている場所(店舗ごとのリンクの一覧)から進むとき
export function rememberCityleagueEvent(
  officialEventId: number,
  event: CityleagueDetailEvent,
): void {
  if (typeof window === "undefined") return;
  if (serverHintEventIds.has(officialEventId)) return;

  hintByEventId.set(officialEventId, { ...hintByEventId.get(officialEventId), event });
}

/*
 * リンクの一覧をブラウザへ渡すための、詰めた形。
 *
 * 1ページに最大700件ほど並ぶので、同じ日の大会で共通する大会名・環境・開催日は1つにまとめ、
 * 1件につき ID・店舗名・リーグ・都道府県だけを持つ。
 */
export type PackedCityleagueEvents = {
  title: string;
  environment: string;
  date: string;
  rows: [id: number, shopName: string, league: string, prefecture: string][];
}[];

export function packCityleagueEvents(
  events: (Parameters<typeof toCityleagueDetailEvent>[0] & { id: number })[],
): PackedCityleagueEvents {
  const groups = new Map<string, PackedCityleagueEvents[number]>();

  for (const event of events) {
    const { title, environment_title, dateText, shop_name, league_title, prefecture_name } =
      toCityleagueDetailEvent(event);
    const key = JSON.stringify([title, environment_title, dateText]);
    const group = groups.get(key) ?? {
      title,
      environment: environment_title,
      date: dateText,
      rows: [],
    };
    group.rows.push([event.id, shop_name, league_title, prefecture_name]);
    groups.set(key, group);
  }

  return [...groups.values()];
}

export function findPackedCityleagueEvent(
  packed: PackedCityleagueEvents,
  officialEventId: number,
): CityleagueDetailEvent | undefined {
  for (const { title, environment, date, rows } of packed) {
    const row = rows.find(([id]) => id === officialEventId);
    if (!row) continue;

    const [, shop_name, league_title, prefecture_name] = row;
    return {
      title,
      environment_title: environment,
      dateText: date,
      shop_name,
      league_title,
      prefecture_name,
    };
  }

  return undefined;
}

// サーバが作った手がかり。入賞の全員が入っているので、一覧で覚えたもの(9位以下は人数だけ)より優先する
export function rememberCityleagueResultHint(
  officialEventId: number,
  hint: CityleagueResultSkeletonHint,
): void {
  if (typeof window === "undefined") return;

  hintByEventId.set(officialEventId, { ...hintByEventId.get(officialEventId), ...hint });
  serverHintEventIds.add(officialEventId);
}

// /cityleague_results/[id]/skeleton_hint の応答。手がかりを作れない大会(結果が無いなど)は null
export type CityleagueResultSkeletonHintResponse = {
  hint: CityleagueResultSkeletonHint | null;
};

// 個別ページのパスなら、その大会の ID
export function cityleagueResultEventIdOfPath(pathname: string): number | undefined {
  const matched = /^\/cityleague_results\/(\d+)$/.exec(pathname);

  return matched ? Number(matched[1]) : undefined;
}

// 取りに行った時刻。押し直しのたびに取り直さない
const hintRequestedAt = new Map<number, number>();
const HINT_REUSE_MS = 60_000;

/*
 * リンク先の個別ページの手がかりを、サーバへ取りに行く(CityleagueResultHintPrefetcher が、
 * リンクに指が触れた時点で呼ぶ)。
 *
 * 骨格(loading.tsx)は押した瞬間に出て、出るときに覚えていることを読む。指が触れてから離れるまで
 * (0.1 秒前後)に届けば、骨格は入賞の全員と呼び名の入った、実体と同じ形になる。間に合わなければ、
 * 今までどおりリンク元が覚えたことで出る(遅れて届いたぶんは、次に開くときに使う)。
 * 取れなくても何も起きない。
 */
export function prefetchCityleagueResultHint(officialEventId: number): void {
  if (typeof window === "undefined") return;

  const requestedAt = hintRequestedAt.get(officialEventId);
  if (requestedAt !== undefined && Date.now() - requestedAt < HINT_REUSE_MS) return;
  hintRequestedAt.set(officialEventId, Date.now());

  fetch(`/cityleague_results/${officialEventId}/skeleton_hint`, {
    headers: { Accept: "application/json" },
    priority: "high",
  })
    .then((response) => (response.ok ? response.json() : null))
    .then((body: CityleagueResultSkeletonHintResponse | null) => {
      if (body?.hint) rememberCityleagueResultHint(officialEventId, body.hint);
      // 作れなかった・断られた(429 など)ときは、次に触れたときに取り直す
      else hintRequestedAt.delete(officialEventId);
    })
    .catch(() => {
      hintRequestedAt.delete(officialEventId);
    });
}

export function cityleagueResultSkeletonHint(
  officialEventId: number,
): CityleagueResultSkeletonHint {
  return hintByEventId.get(officialEventId) ?? {};
}
