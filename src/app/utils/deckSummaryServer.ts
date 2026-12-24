import { DeckSummaryType } from "@app/types/deckcard";
import { mapWithConcurrency } from "@app/utils/concurrency";
import { isDeckCardDetail } from "@app/utils/deckcard";
import { buildDeckSummary } from "@app/utils/deckSummary";

// デッキコードからカード内訳の要約を、サーバコンポーネントで取得する。
//
// シティリーグ結果ページはこれまでデッキを CDN の画像とデッキコードでしか出しておらず、
// 「優勝デッキ」と題しながら本文には何のデッキかが一文字も無かった。検索エンジンに
// カード名・主なポケモンを読ませるため、クライアントではなくここで取得して HTML に載せる。

// デッキコードの中身は公式サイト側で不変なので長くキャッシュする。
// deckcard-api 側でカード名の表記が直ることはあるため、無期限にはしない。
const REVALIDATE_SECONDS = 60 * 60 * 24 * 30;

/*
 * 一度に投げる本数。
 *
 * 1ページに並ぶ入賞デッキは最大16件。以前は6本ずつに絞っていたが、その根拠だった
 * 「公式サイトへの同時要求を抑える」は実態と食い違っていた。deckcard-api は
 * まず自社CDNを見て、404 のときだけ公式サイトへ回る作りで、本番ログ(6時間)では
 * CDN 65% / 公式サイト 35% だった。1ページあたりの本数は変わらず、時間的に詰まるだけになる。
 *
 * 一方で6本ずつだと16件が3往復ぶんに割れ、1件あたり平均0.3秒(本番実測)なので
 * 内訳が揃うまで1秒近くかかっていた。16にすれば1往復で済む。
 *
 * 受け側の deckcard-api はコネクションプールを32本に広げてある
 * (app/scraping/fetcher.py の POOL_SIZE)。ここを増やすときは向こうも併せて見ること。
 */
const CONCURRENCY = 16;

function deckcardApiUrl(code: string): string {
  return `https://${process.env.VSRECORDER_DOMAIN}/api/v1beta/deckcards/${encodeURIComponent(code)}/detail`;
}

/*
 * 取りに行っている最中の内訳。サーバのプロセスの中で、要求をまたいで分け合う。
 *
 * Next の fetch は、同じ URL でも要求が別なら別々に上流へ出る(Data Cache に載るのは答えが返ってから)。
 * 個別ページをリンクから開くと、骨格の手がかりの経路(/cityleague_results/[id]/skeleton_hint)が先に
 * 取りに行き、0.1 秒ほど遅れてページ本体が同じ内訳を取りに行く。キャッシュに無い大会では、その両方が
 * deckcard-api(と、その先の公式サイト)へ出ていた(手元の計測で、5 大会ぶん 62 デッキのうち 36 デッキが 2 回)。
 * 先に出たほうの答えを待てば 1 回で済み、手がかりと本体が同じ時点で揃う。
 */
const fetchingByCode = new Map<string, Promise<DeckSummaryType | null>>();

// 取れなければ null。カード内訳は本文の付随物なので、失敗してもページ自体は出す
// (画像とデッキコードだけの、これまでどおりの表示になる)。
export function getDeckSummary(code: string): Promise<DeckSummaryType | null> {
  if (!code) return Promise.resolve(null);

  const sharing = fetchingByCode.get(code);
  if (sharing) return sharing;

  const fetching = fetchDeckSummary(code).finally(() => {
    if (fetchingByCode.get(code) === fetching) fetchingByCode.delete(code);
  });
  fetchingByCode.set(code, fetching);

  return fetching;
}

async function fetchDeckSummary(code: string): Promise<DeckSummaryType | null> {
  let res: Response;

  try {
    res = await fetch(deckcardApiUrl(code), {
      method: "GET",
      headers: { Accept: "application/json" },
      next: { revalidate: REVALIDATE_SECONDS },
    });
  } catch {
    return null;
  }

  if (!res.ok) return null;

  const detail: unknown = await res.json().catch(() => null);

  if (!isDeckCardDetail(detail)) return null;

  return buildDeckSummary(code, detail);
}

// 複数のデッキコードをまとめて引く。デッキコードをキーにした辞書を返し、取れなかったものは含めない。
export async function getDeckSummaries(
  codes: string[],
): Promise<Record<string, DeckSummaryType>> {
  const unique = [...new Set(codes.filter((code) => !!code))];

  const summaries = await mapWithConcurrency(unique, CONCURRENCY, getDeckSummary);

  const byCode: Record<string, DeckSummaryType> = {};

  unique.forEach((code, index) => {
    const summary = summaries[index];
    if (summary) byCode[code] = summary;
  });

  return byCode;
}
