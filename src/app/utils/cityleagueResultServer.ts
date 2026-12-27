import { cache } from "react";

import { CityleagueResultType } from "@app/types/cityleague_result";
import { DeckArchetypeMap, DeckArchetypeType } from "@app/types/deck_archetype";
import { DeckSummaryType } from "@app/types/deckcard";
import { OfficialEventType } from "@app/types/official_event";
import {
  getCityleagueResultByOfficialEventId,
  getOfficialEventById,
} from "@app/utils/cityleague";
import { getRecentDeckArchetypes } from "@app/utils/cityleagueAwaitingServer";
import { toCityleagueDetailEvent } from "@app/utils/cityleagueResultDetail";
import { CityleagueUpcomingInfo, toCityleagueUpcoming } from "@app/utils/cityleagueUpcoming";
import {
  CityleagueResultSkeletonHint,
  classifiedDeckNames,
} from "@app/utils/cityleagueResultSkeletonHint";
import { todayJSTDateString } from "@app/utils/date";
import {
  deckDisplayName,
  isDeckArchetypeSeason,
  isHiddenWhileAwaiting,
  isWithinDeckArchetypeWait,
} from "@app/utils/deckArchetype";
import { getDeckArchetypesByEvent } from "@app/utils/deckArchetypeServer";
import { getDeckSummary } from "@app/utils/deckSummaryServer";
import { withinLimit } from "@app/utils/withinLimit";

/*
 * シティリーグ結果(個別)のページ本体と、その骨格の手がかりの両方が使う取得。
 * 同じ URL・オプションの fetch なので、同じ描画の中では1回しか取りに行かない(メモ化)。
 */

// description と構造化データに載せる優勝者と、その優勝デッキの呼び名。
// 呼び名はデッキ分類(バトラボ)の名前を優先し、無ければ主なポケモン(deckDisplayName)。
// 本文の冒頭(CityleagueResultByOfficialEventId)と同じ決め方にして、文言が食い違わないようにする
// archetype は OGP 画像に優勝デッキを載せるために持ち回る(分類が無ければ undefined)
export type DescriptionWinner = {
  playerName: string;
  deckName: string;
  // デッキコード → 呼び名。分類のあるデッキと優勝デッキのぶん(本文を待つ間の骨格に使う)
  deckNames: Record<string, string>;
  archetype: DeckArchetypeType | undefined;
  // 分類が付くシーズンの大会で、優勝者がデッキコードを掲載していない(OGP 画像を「デッキコード未掲載」にする)
  missingDeckCode: boolean;
};

export async function getDescriptionWinner(
  officialEventId: number,
  cityleagueResult: CityleagueResultType | null,
): Promise<DescriptionWinner | null> {
  const winner = cityleagueResult?.results.find((result) => result.rank === 1);
  if (!winner) return null;

  // 本文と同じ URL・オプションの fetch なので、同じ描画の中では1回しか取りに行かない(メモ化)
  const [summary, archetypes] = await Promise.all([
    winner.deck_code ? getDeckSummary(winner.deck_code) : Promise.resolve(null),
    isDeckArchetypeSeason(cityleagueResult?.cityleague_schedule_id)
      ? getDeckArchetypesByEvent(officialEventId)
      : Promise.resolve<DeckArchetypeMap>({}),
  ]);

  const archetype = archetypes[winner.deck_code];

  const deckName = deckDisplayName(archetype, summary ?? undefined);

  return {
    playerName: winner.player_name,
    deckName,
    deckNames: {
      ...classifiedDeckNames(cityleagueResult?.results ?? [], archetypes),
      [winner.deck_code]: deckName,
    },
    archetype,
    missingDeckCode:
      !winner.deck_code && isDeckArchetypeSeason(cityleagueResult?.cityleague_schedule_id),
  };
}

/*
 * 入賞デッキの分類(バトラボ)がまだ揃わない大会か。
 *
 * 大会結果はバトラボの索引より 15〜35 分早く入る。その間は一覧・ホームでも出していないので、
 * ここでも結果の登録前と同じく「無い」ものとして扱う。判定は一覧・ハブと同じサーバの 1 枚
 * (cityleagueAwaitingServer)を見る(この大会だけを別に照会すると、照会ごとのキャッシュの差で
 * 一覧と食い違う)。判定を作れなければ出す。開催日が待つ期間(今日・昨日)を過ぎた大会は、
 * 分類が無くても出す。
 */
export async function isEventAwaitingArchetypes(
  officialEventId: number,
  cityleagueResult: CityleagueResultType,
): Promise<boolean> {
  if (!isDeckArchetypeSeason(cityleagueResult.cityleague_schedule_id)) return false;
  if (!isWithinDeckArchetypeWait(cityleagueResult.date, todayJSTDateString())) return false;

  return isHiddenWhileAwaiting(
    officialEventId,
    cityleagueResult.date,
    await getRecentDeckArchetypes(),
  );
}

/*
 * 入賞デッキのカード内訳のうち、もう届いているぶん(1回の描画ごと)。
 *
 * 分類(バトラボ)の無いデッキは、内訳から選んだ主なポケモンで呼ぶ。内訳は本文が待っているもの
 * なので、骨格を出す時点では揃っていないが、Data Cache にあるものはすぐ届く。届いたぶんだけでも
 * 骨格に入れると、情報カードの「順位ごとのデッキ」の行数が実体と同じになる。
 *
 * 本文(getDeckSummaries)と同じ URL・オプションの fetch なので、上流への往復は増えない。
 * layout(URL から直接開いたとき)と page が同じ1枚を見るので、page の fallback で分かっている
 * 呼び名は、layout が骨格に渡したものより減らない。
 */
type DeckSummaryBoard = {
  arrived: Record<string, DeckSummaryType | null>;
  all?: Promise<unknown>;
};

// React の cache は描画をまたがないので、覚えたものが次の閲覧に残ることは無い
const deckSummaryBoards = cache(() => new Map<number, DeckSummaryBoard>());

export function watchDeckSummaries(
  officialEventId: number,
  cityleagueResult: CityleagueResultType,
): DeckSummaryBoard {
  const boards = deckSummaryBoards();
  const board = boards.get(officialEventId) ?? { arrived: {} };
  boards.set(officialEventId, board);

  board.all ??= Promise.all(
    [...new Set(cityleagueResult.results.map((result) => result.deck_code))]
      .filter((code) => !!code)
      .map(async (code) => {
        // 取れなかったものは null(呼び名が無いと決まる。本文でも名前は出ない)
        board.arrived[code] = await getDeckSummary(code).catch(() => null);
      }),
  );

  return board;
}

/*
 * カード内訳が揃うのを、上限まで待つ(揃えばその時点で進む)。揃ったら true。
 *
 * 骨格を作る所は、どこもこれを通す(手がかりを作る getCityleagueResultHint と、ページ本体の fallback)。
 * 片方だけが待たずに骨格を出すと、そちらが先に画面に出て、呼び名の欠けた骨格になる。
 */
export async function settleDeckSummaries(
  board: DeckSummaryBoard,
  limit: AbortSignal,
): Promise<boolean> {
  if (!board.all) return true;

  return (await withinLimit(board.all.then(() => true), limit)) === true;
}

// 届いているカード内訳から決まる、分類の無いデッキの呼び名(分類のあるデッキは分類名が優先)
export function arrivedDeckNames(board: DeckSummaryBoard): Record<string, string> {
  return Object.fromEntries(
    Object.entries(board.arrived).map(([code, summary]) => [
      code,
      deckDisplayName(undefined, summary ?? undefined),
    ]),
  );
}

/*
 * 結果を出せない大会(結果がまだ無い・分類待ちで隠している)の、代わりに出す開催情報。
 * 出さない大会(シティリーグでない・開催日から日が経ちすぎた)は undefined(404 にする)。
 *
 * ページ本体・題名や説明(generateMetadata)・骨格の手がかりの 3 か所が同じ決め方をするように、ここを通す。
 */
export function cityleagueUpcomingOf(
  event: OfficialEventType,
  { resultsHidden = false }: { resultsHidden?: boolean } = {},
): CityleagueUpcomingInfo | undefined {
  return toCityleagueUpcoming(event, todayJSTDateString(), { resultsHidden });
}

// 結果がまだ載っていない大会の、骨格の手がかり
function cityleagueUpcomingHint(
  event: OfficialEventType,
  upcoming: CityleagueUpcomingInfo | undefined,
): CityleagueResultSkeletonHint | undefined {
  return upcoming ? { event: toCityleagueDetailEvent(event), upcoming } : undefined;
}

// 大会と入賞が分かった時点での、骨格の手がかり。deckNames は呼び名の決まっているデッキだけ
export function cityleagueResultHint(
  event: OfficialEventType,
  cityleagueResult: CityleagueResultType,
  deckNames: Record<string, string> | undefined,
): CityleagueResultSkeletonHint {
  return {
    event: toCityleagueDetailEvent(event),
    results: cityleagueResult.results,
    deckNames,
  };
}

/*
 * カード内訳を待つ上限(手がかりを作り始めてから)。
 *
 * 分類の無いデッキの呼び名は内訳から決まるので、内訳が揃えば骨格の情報カードは実体と同じ行数に
 * なる。Data Cache にある内訳は数 ms で届く。無いものは deckcard-api が引き、手元の控えから
 * 答えられれば 0.1 秒以内、公式サイトへ取りに行くと 1 件 0.2〜0.4 秒かかる。
 *
 * 骨格が出るのを待たせてでも揃える。揃った時点で返すので、待つのは、その大会の内訳がまだ
 * キャッシュに無いときだけ(本番の抜き取りでは 33 件中 2 件で、どちらも 0.1 秒以内に届いた)。
 *
 *   - URL から直接開いたとき: 最初の表示がそのぶん遅れる。揃えば本文もほぼ同時に届く。上限は
 *     hintForDirectOpen の上限(0.5 秒)より短くして、時間切れでも大会と入賞の人数は渡せるようにする
 *   - 画面の中のリンクから開くとき: 骨格は手がかりが届くまで出るのを待つ(useCityleagueResultHint)ので、
 *     骨格が出るのがそのぶん遅れる。ページ本体の取得は進んでいるので、実体が出るのは遅れない
 *
 * ページ本体(page.tsx)も、自分の fallback を流す前に同じ上限まで待つ。待たずに流すと、内訳が
 * キャッシュに無い大会では、呼び名の欠けた fallback が手がかり待ちの骨格より先に届いて、そちらが出る。
 * 取りに行っている最中の内訳は要求をまたいで分け合うので(getDeckSummary)、手がかりの経路と本体は
 * 同じ時点で揃う。
 */
export const DECK_SUMMARY_WAIT_MS = 400;

/*
 * 個別ページの骨格の手がかり。URL から直接開いたとき(layout の hintForDirectOpen)と、
 * 画面の中のリンクに触れたとき(/cityleague_results/[id]/skeleton_hint)に作る。
 *
 * 大会・入賞・デッキ分類(どれも速い)は待つ。カード内訳は deckSummaryWaitMs までに届いたぶんを使う。
 * 結果がまだ載っていない大会(結果が無い・分類待ちで隠している)では、開催情報の手がかりを返す。
 * 404 になる大会では何も返さない。
 */
export async function getCityleagueResultHint(
  officialEventId: number,
  deckSummaryWaitMs: number,
): Promise<CityleagueResultSkeletonHint | undefined> {
  if (!Number.isInteger(officialEventId)) return undefined;

  const deckSummaryLimit = AbortSignal.timeout(deckSummaryWaitMs);

  const [event, cityleagueResult] = await Promise.all([
    getOfficialEventById(officialEventId),
    getCityleagueResultByOfficialEventId(officialEventId),
  ]);
  if (!event) return undefined;
  if (!cityleagueResult) return cityleagueUpcomingHint(event, cityleagueUpcomingOf(event));

  // 内訳は先に投げておき、分類を待つあいだに届くぶんも拾う
  const board = watchDeckSummaries(officialEventId, cityleagueResult);

  const [archetypes, isAwaiting] = await Promise.all([
    isDeckArchetypeSeason(cityleagueResult.cityleague_schedule_id)
      ? getDeckArchetypesByEvent(officialEventId)
      : Promise.resolve<DeckArchetypeMap>({}),
    isEventAwaitingArchetypes(officialEventId, cityleagueResult),
  ]);
  if (isAwaiting) {
    return cityleagueUpcomingHint(event, cityleagueUpcomingOf(event, { resultsHidden: true }));
  }

  await settleDeckSummaries(board, deckSummaryLimit);

  return cityleagueResultHint(event, cityleagueResult, {
    ...arrivedDeckNames(board),
    ...classifiedDeckNames(cityleagueResult.results, archetypes),
  });
}
