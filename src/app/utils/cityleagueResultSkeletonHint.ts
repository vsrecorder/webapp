import { CityleagueResultType } from "@app/types/cityleague_result";
import { DeckArchetypeMap } from "@app/types/deck_archetype";
import {
  CityleagueDetailEntry,
  CityleagueDetailEvent,
  toCityleagueDetailEvent,
} from "@app/utils/cityleagueResultDetail";
import { CityleagueUpcomingInfo } from "@app/utils/cityleagueUpcoming";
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
  /*
   * 結果がまだ載っていない大会(開催前・当日・開催直後)。あれば、骨格は結果の形ではなく
   * 開催情報のページ(CityleagueUpcomingEvent)をそのまま出す。サーバだけが決める
   * (リンク元は、その大会に結果があるかを知らないことがある)。
   */
  upcoming?: CityleagueUpcomingInfo;
};

/*
 * 覚えている手がかりに、サーバが作った手がかりを重ねる。
 *
 * 結果の有無はサーバの言うとおりにする。開催前に覚えた「結果はまだ」を、結果が載ったあとの
 * 手がかり(upcoming を持たない)で消し、その逆では入賞や呼び名を残さない。項目ごとに重ねるだけだと、
 * 同じ画面を開いたまま結果が載った大会で、開催情報の形の骨格が出続ける。
 */
export function mergeCityleagueResultHint(
  remembered: CityleagueResultSkeletonHint | undefined,
  fromServer: CityleagueResultSkeletonHint,
): CityleagueResultSkeletonHint {
  if (fromServer.upcoming) return { event: fromServer.event, upcoming: fromServer.upcoming };

  const merged = { ...remembered, ...fromServer };
  delete merged.upcoming;

  return merged;
}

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

/*
 * 呼び名の揃った手がかりを覚えた大会。もう取り直さないし、骨格が出るのを待たせない。
 *
 * サーバは、カード内訳を上限(0.4 秒)までしか待たない。間に合わなかったデッキは deckNames に
 * 載らずに届く(呼び名が無いと決まったものは、空文字で載る)。そういう欠けた手がかりを「もう覚えた」
 * ことにすると、同じ大会を次に押したときも、欠けたままの骨格が待たずに出てしまう。
 */
const settledHintEventIds = new Set<number>();

function isSettledHint({ results, deckNames }: CityleagueResultSkeletonHint): boolean {
  if (!results || !deckNames) return false;

  return results.every(({ deck_code }) => !deck_code || deck_code in deckNames);
}

// サーバが作った手がかり。入賞の全員が入っているので、一覧で覚えたもの(9位以下は人数だけ)より優先する
export function rememberCityleagueResultHint(
  officialEventId: number,
  hint: CityleagueResultSkeletonHint,
): void {
  if (typeof window === "undefined") return;

  const settled = isSettledHint(hint);
  // 揃ったものを、あとから届いた欠けたもので上書きしない
  if (!settled && settledHintEventIds.has(officialEventId)) return;

  hintByEventId.set(
    officialEventId,
    mergeCityleagueResultHint(hintByEventId.get(officialEventId), hint),
  );
  serverHintEventIds.add(officialEventId);
  if (settled) settledHintEventIds.add(officialEventId);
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
 * 取りに行っている最中の手がかり。骨格(loading.tsx)は、これが届くまで出るのを待つ
 * (useCityleagueResultHint → pendingCityleagueResultHint)。待っているあいだは押す前の画面のまま。
 *
 * 待つ時間は2段:
 *   1. 手がかりが届くまで。上限は HINT_WAIT_LIMIT_MS(取りに行ってから)。通信が切れている・極端に
 *      遅いときに、押したのに何も起きない時間を延ばさないため。過ぎたら、今までどおりリンク元が
 *      覚えたことで骨格を出す(そのときは実体に差し替わるときにずれうる)
 *   2. 届いたあと、PAGE_GRACE_MS だけ、ページ本体が届くのを待つ。本体が先に届けば、骨格を出さずに
 *      実体が出る。待たせた末に手がかりが届くのは、本体が届く少し前(押してから離すまでの時間ぶん)
 *      なので、そこで骨格を出すと、すぐあとに本体が届いても、React が骨格を 0.3 秒は保ってから
 *      差し替える(出したばかりの fallback をすぐ消さない作り)。往復 0.3 秒の回線で、本体は 0.30 秒で
 *      届いているのに実体が出るのは 0.54 秒になっていた。保つ時間と同じだけ待てば、本体がその間に
 *      届く限り、実体は届いた時点で出る
 *
 * 押した時点でもう届いている(速い回線。押してから離すまでに届く)なら、どちらも待たずに骨格が出る。
 */
export const HINT_WAIT_LIMIT_MS = 1000;
export const PAGE_GRACE_MS = 300;

type PendingHint = {
  // 手がかりが届いた("arrived")か、上限が過ぎた("timeout")か
  arrival: Promise<"arrived" | "timeout">;
  // 骨格が待ち始めたときに作る。待ち始めたら、片づくまで同じものを返す(use に渡すので作り直さない)
  waited?: Promise<void>;
};
const pendingHintByEventId = new Map<number, PendingHint>();

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/*
 * 見込みで(リンクに指が触れただけで)取りに行ける回数。この時間のあいだに、この件数まで。
 *
 * 指でのスクロールも、始まりはリンクに触れる。リンクの並ぶページを続けて送ると、そのたびに別の大会の
 * ぶんを取りに行ってしまうので、続けては絞る(ページ表示と同じ流量の枠で数えられる経路でもある)。
 * 絞られても、クリックでは必ず取りに行く。
 */
const SPECULATIVE_WINDOW_MS = 8000;
const SPECULATIVE_MAX_IN_WINDOW = 4;
let speculativeRequestedAt: number[] = [];

function takeSpeculativeSlot(now: number): boolean {
  speculativeRequestedAt = speculativeRequestedAt.filter((at) => now - at < SPECULATIVE_WINDOW_MS);
  if (speculativeRequestedAt.length >= SPECULATIVE_MAX_IN_WINDOW) return false;

  speculativeRequestedAt.push(now);
  return true;
}

/*
 * リンク先の個別ページの手がかりを、サーバへ取りに行く(呼ぶのは CityleagueResultHintPrefetcher)。
 *
 * 骨格(loading.tsx)は押した瞬間に出ようとするが、リンク元の知らないこと(一覧に載っていない
 * 9位以下・分類の無いデッキの呼び名。リンクの一覧なら入賞そのもの)があると、実体と形が合わない。
 * そこで、骨格は手がかりが届くまで出るのを待つ(pendingCityleagueResultHint)。取れなくても、
 * 待ちが解けるだけ。
 *
 * speculative は、まだ押すと決まっていない時点(リンクに指が触れた)での呼び出し。押してから離すまで
 * (0.1 秒前後)を先に使えるので、そのぶん骨格が早く出る。
 */
export function prefetchCityleagueResultHint(
  officialEventId: number,
  { speculative = false }: { speculative?: boolean } = {},
): void {
  if (typeof window === "undefined") return;

  const now = Date.now();
  const requestedAt = hintRequestedAt.get(officialEventId);
  if (requestedAt !== undefined && now - requestedAt < HINT_REUSE_MS) return;
  if (speculative && !takeSpeculativeSlot(now)) return;
  hintRequestedAt.set(officialEventId, now);

  const arrived = fetch(`/cityleague_results/${officialEventId}/skeleton_hint`, {
    headers: { Accept: "application/json" },
    priority: "high",
  })
    .then((response) => (response.ok ? response.json() : null))
    .then((body: CityleagueResultSkeletonHintResponse | null) => {
      if (body?.hint) rememberCityleagueResultHint(officialEventId, body.hint);
      // 作れなかった・断られた(429 など)・呼び名が欠けて届いたときは、次に押したときに取り直す
      if (!settledHintEventIds.has(officialEventId)) hintRequestedAt.delete(officialEventId);
    })
    .catch(() => {
      hintRequestedAt.delete(officialEventId);
    });

  const pending: PendingHint = {
    arrival: Promise.race([
      arrived.then(() => "arrived" as const),
      sleep(HINT_WAIT_LIMIT_MS).then(() => "timeout" as const),
    ]),
  };
  pendingHintByEventId.set(officialEventId, pending);

  // 骨格が待ち始めていなければ、ここで片づく(待ち始めていれば、待ちが解けたときに片づく)
  void pending.arrival.then(() => {
    if (!pending.waited && pendingHintByEventId.get(officialEventId) === pending) {
      pendingHintByEventId.delete(officialEventId);
    }
  });
}

/*
 * 骨格が出るのを待つべき相手(描画の中で呼ぶ)。待たなくてよければ undefined。
 *
 * 取りに行っている最中に呼ばれたら、そこから待ち始める。待ち始めたあとは、手がかりが届いて
 * 「揃った」ことになっても、片づくまで同じものを返す(本体を待つ時間が残っている)。
 */
export function pendingCityleagueResultHint(officialEventId: number): Promise<void> | undefined {
  const pending = pendingHintByEventId.get(officialEventId);
  if (!pending) return undefined;
  if (pending.waited) return pending.waited;
  // 呼び名の揃った手がかりをもう覚えている大会(取り直しの最中)では、待たない
  if (settledHintEventIds.has(officialEventId)) return undefined;

  pending.waited = pending.arrival
    .then((outcome) => (outcome === "arrived" ? sleep(PAGE_GRACE_MS) : undefined))
    .then(() => {
      if (pendingHintByEventId.get(officialEventId) === pending) {
        pendingHintByEventId.delete(officialEventId);
      }
    });

  return pending.waited;
}

export function cityleagueResultSkeletonHint(
  officialEventId: number,
): CityleagueResultSkeletonHint {
  return hintByEventId.get(officialEventId) ?? {};
}
