import { DeckGetByIdResponseType } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";
import { DeckCodeUsageStatType, DeckUsageStatType } from "@app/types/deck_usage_stat";
import { MatchSummariesGetResponseType, MatchSummaryType } from "@app/types/match";
import { OfficialEventGetByIdResponseType } from "@app/types/official_event";
import { RecordGetResponseType, RecordType } from "@app/types/record";
import { TagGetResponseType } from "@app/types/tag";
import { TonamelEventGetByIdResponseType } from "@app/types/tonamel_event";
import { UnofficialEventGetByIdResponseType } from "@app/types/unofficial_event";
import { UserPlayerCityleagueResultsGetResponseType } from "@app/types/user_player";
import {
  YearDeckListType,
  YearMemorableEventType,
  YearReportExtrasType,
  YearTrophiesType,
} from "@app/types/year_report";

import {
  cleanOfficialEventTitle,
  getEventIconUrl,
  getEventVenueLabel,
} from "@app/components/organisms/Record/officialEventHelpers";
import { STAR_KINDS, stampKind } from "@app/utils/eventStamps";
import { toJSTDateString } from "@app/utils/date";
import { fetchUpstream, UpstreamError, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";
import { pickYearDeckCodeIds } from "@app/utils/yearDeckList";
import {
  pickEventCandidates,
  rankMemorableEvents,
  STAR_OFFICIAL_TYPE_IDS,
  type OfficialEventPlacement,
  type ResolvedYearEvent,
  type YearEventCandidate,
} from "@app/utils/yearHighlights";
import {
  buildYearTrophies,
  cityleagueRankToPlacement,
  placementStyle,
  type OfficialPlacement,
} from "@app/utils/yearTrophies";

/*
 * 年のバトルレポートだけが使う材料(思い出の大会・デッキのレシピ)を、上流から組み立てる。
 *
 * 戦績・デッキ・相手の集計は、ほかの期間と同じ集計 API(year=YYYY)をブラウザから引く。
 * ここで作るのは、記録1件ずつの結果と大会名が要る「思い出の大会」・「入賞のまとめ」と、
 * デッキコードが要る「今年のデッキ」のレシピ。取れなければ空で返し、そのカードを出さない
 * (年のレポートの本体は集計だけで成り立つ)。
 */

// 上流の一覧の上限(helper.MaxLimit)
const RECORDS_PAGE_LIMIT = 100;
// 1年ぶんの記録を取るページ数の上限(500件)。超える人は新しい500件から選ぶ
const RECORDS_MAX_PAGES = 5;
// 対戦の集計を一度に引ける記録の数(上流の helper.MaxRecordIds)
const SUMMARY_CHUNK_SIZE = 50;
// レシピを出すデッキの数
const DECK_LIST_LIMIT = 3;
// 周辺情報1本の上限。Tonamel は初回だけ外部サイトへ取りに行くことがある(utils/recordListServer と同じ)
const DETAIL_TIMEOUT_MS = 2500;
// 記録と対戦を丸ごと数えるので、トークンが途中で切れないよう長めに取る(カレンダーと同じ)
const TOKEN_EXPIRES_IN = "60s";

function authHeaders(token: string): HeadersInit {
  return { Accept: "application/json", Authorization: "Bearer " + token };
}

// 取れなければ null(ログだけ残す)。1本の失敗で全体を失敗にしない
async function getOptional<T>(label: string, url: string, headers: HeadersInit): Promise<T | null> {
  try {
    return await fetchUpstream<T>(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(DETAIL_TIMEOUT_MS),
    });
  } catch (error) {
    console.error(`failed to fetch ${label} for the year report`, error);
    return null;
  }
}

// その年(1月1日〜12月31日)の記録を、新しい順にページをたどって集める。
// officialTypeId を渡すと、その種別の公式イベントの記録だけになる
async function fetchYearRecords(
  year: string,
  headers: HeadersInit,
  officialTypeId?: number,
): Promise<RecordType[]> {
  const records: RecordType[] = [];
  let cursor = "";

  for (let page = 0; page < RECORDS_MAX_PAGES; page++) {
    const query = new URLSearchParams({
      limit: String(RECORDS_PAGE_LIMIT),
      from_date: `${year}-01-01`,
      to_date: `${year}-12-31`,
      cursor,
    });
    if (officialTypeId !== undefined) query.set("official_type_id", String(officialTypeId));
    const fetched = await fetchUpstream<RecordGetResponseType>(
      upstreamUrl`/api/v1beta/records?${query}`,
      { method: "GET", headers },
    );
    if (!Array.isArray(fetched?.records) || fetched.records.length === 0) break;

    records.push(...fetched.records);

    const lastCursor = fetched.records[fetched.records.length - 1]?.cursor || "";
    // 1ページに満たないか、カーソルが進まないならそこで終わり
    if (fetched.records.length < RECORDS_PAGE_LIMIT || !lastCursor || lastCursor === cursor) break;
    cursor = lastCursor;
  }

  return records;
}

type Summaries = {
  summaries: Map<string, MatchSummaryType>;
  // 全部のぶんが引けたか。欠けた集計で数えると、全勝や入賞が実際より少なく出る
  complete: boolean;
};

// 記録ごとの対戦の集計。上限(50件)ごとに分けて引く。引けなかったぶんは入らず、complete が false になる
async function fetchSummaries(recordIds: string[], headers: HeadersInit): Promise<Summaries> {
  const chunks: string[][] = [];
  for (let i = 0; i < recordIds.length; i += SUMMARY_CHUNK_SIZE) {
    chunks.push(recordIds.slice(i, i + SUMMARY_CHUNK_SIZE));
  }

  const results = await Promise.all(
    chunks.map((chunk) => {
      const query = new URLSearchParams({ record_ids: chunk.join(",") });
      return getOptional<MatchSummariesGetResponseType>(
        "match summaries",
        upstreamUrl`/api/v1beta/matches/summary?${query}`,
        headers,
      );
    }),
  );

  const summaries = new Map<string, MatchSummaryType>();
  let complete = true;
  for (const result of results) {
    if (!Array.isArray(result?.summaries)) {
      complete = false;
      continue;
    }
    for (const summary of result.summaries) summaries.set(summary.record_id, summary);
  }
  return { summaries, complete };
}

type YearRecords = Summaries & { records: RecordType[] };

// その年の記録と、記録ごとの対戦の集計。思い出の大会・入賞のまとめ・デッキのレシピが同じものを使う
async function fetchYearRecordsWithSummaries(
  year: string,
  headers: HeadersInit,
): Promise<YearRecords> {
  const records = await fetchYearRecords(year, headers);
  if (records.length === 0) return { records, summaries: new Map(), complete: true };

  const fetched = await fetchSummaries(
    records.map((record) => record.data.id),
    headers,
  );
  return { records, ...fetched };
}

/*
 * 連携したプレイヤーIDの、その年のシティリーグ公式結果(入賞)。
 *
 * 上流はシーズン(9月〜翌8月)ごとに返すので、暦年にかかる2つのシーズン(その年と翌年)を引いて、
 * 開催日がその年のものだけを残す。プレイヤーIDを連携していない人・まだ無いシーズン(404)と、
 * 連携機能の停止中(503)は、どれも「公式結果は無い」として空で返す(連携していない人のほうが
 * 多いので、ログにも残さない)。それ以外の失敗はログに残して空で返す(記録のタグの入賞は出せる)。
 */
async function fetchOfficialPlacements(
  year: string,
  headers: HeadersInit,
): Promise<OfficialPlacement[]> {
  const seasons = [year, String(Number(year) + 1)];

  const responses = await Promise.all(
    seasons.map(async (season) => {
      const query = new URLSearchParams({ season });
      try {
        return await fetchUpstream<UserPlayerCityleagueResultsGetResponseType>(
          upstreamUrl`/api/v1beta/usersplayers/cityleague_results?${query}`,
          { method: "GET", headers, signal: AbortSignal.timeout(DETAIL_TIMEOUT_MS) },
        );
      } catch (error) {
        // 404 は「連携していない」「そのシーズンがまだ無い」、503 は「連携機能の停止中」。想定どおりなので黙って空にする
        const expected =
          error instanceof UpstreamError && (error.status === 404 || error.status === 503);
        if (!expected) {
          console.error("failed to fetch cityleague results for the year report", error);
        }
        return null;
      }
    }),
  );

  const placements: OfficialPlacement[] = [];
  for (const response of responses) {
    for (const result of response?.results ?? []) {
      if (!result.date || !toJSTDateString(result.date).startsWith(`${year}-`)) continue;
      const rank = cityleagueRankToPlacement(result.rank);
      if (rank === null || !result.official_event_id) continue;
      placements.push({ officialEventId: result.official_event_id, rank });
    }
  }
  return placements;
}

type ResolvedEvent = ResolvedYearEvent & {
  title: string;
  typeLabel: string;
  venueLabel: string;
  iconUrl: string | null;
};

// 大会名の中の続いた空白(全角を含む)を1つにする。リーグ区分の注記を落としたあとに空白が2つ残ることがある
function tidyTitle(title: string): string {
  return title.replace(/[\s\u3000]+/g, " ").trim();
}

// 候補のイベントを引いて、大会名と種類を付ける。イベントが引けなかった候補は落とす
async function resolveEvent(
  candidate: YearEventCandidate,
  headers: HeadersInit,
): Promise<ResolvedEvent | null> {
  switch (candidate.eventType) {
    case "official": {
      const event = await getOptional<OfficialEventGetByIdResponseType>(
        "official event",
        upstreamUrl`/api/v1beta/official_events/${candidate.officialEventId}`,
        headers,
      );
      if (!event?.title) return null;
      const { kind, typeName } = stampKind(event);
      return {
        ...candidate,
        kind,
        title: tidyTitle(cleanOfficialEventTitle(event.title)),
        // 「その他」「大型大会」は中身がまちまち(教室・争奪戦など)なので、種類の名前としては出さない
        typeLabel: kind === "official_other" ? "公式イベント" : typeName,
        venueLabel: getEventVenueLabel(event),
        iconUrl: getEventIconUrl(event),
      };
    }
    case "tonamel": {
      const event = await getOptional<TonamelEventGetByIdResponseType>(
        "tonamel event",
        upstreamUrl`/api/v1beta/tonamel_events/${candidate.tonamelEventId}`,
        headers,
      );
      if (!event?.title) return null;
      return {
        ...candidate,
        kind: "tonamel",
        title: tidyTitle(event.title),
        typeLabel: "Tonamel",
        venueLabel: "",
        iconUrl: null,
      };
    }
    case "unofficial": {
      const event = await getOptional<UnofficialEventGetByIdResponseType>(
        "unofficial event",
        upstreamUrl`/api/v1beta/unofficial_events/${candidate.unofficialEventId}`,
        headers,
      );
      if (!event?.title) return null;
      return {
        ...candidate,
        kind: "unofficial",
        title: tidyTitle(event.title),
        typeLabel: "自由形式",
        venueLabel: "",
        iconUrl: null,
      };
    }
  }
}

type EventsAndTrophies = {
  events: YearMemorableEventType[];
  trophies: YearTrophiesType | null;
};

// 思い出の大会と入賞のまとめ。どちらもその年の記録・対戦の集計・順位のプリセットから作るので、まとめて引く
async function fetchEventsAndTrophies(
  year: string,
  headers: HeadersInit,
  yearRecords: Promise<YearRecords>,
): Promise<EventsAndTrophies> {
  const [{ records, summaries, complete }, starRecords, placementTags, officialPlacements] = await Promise.all([
    yearRecords,
    /*
     * 大型大会・シティリーグの種別の記録。対戦数が少なくても候補に残すために、種別で絞って引く
     * (記録の一覧には種別が載っていないので、全部の公式イベントを1つずつ引かずに済ませる)。
     * 取れなくても、順位のタグと対戦数だけで候補を選べる。
     */
    Promise.all(
      STAR_OFFICIAL_TYPE_IDS.map((typeId) =>
        fetchYearRecords(year, headers, typeId).catch((error) => {
          console.error("failed to fetch star event records for the year report", error);
          return [] as RecordType[];
        }),
      ),
    ),
    // 大会順位のプリセット。優勝から順に並んで返る(上流が id の昇順で返し、その順に振ってある)
    getOptional<TagGetResponseType>(
      "placement tags",
      upstreamUrl`/api/v1beta/tags/presets?category=placement`,
      headers,
    ),
    fetchOfficialPlacements(year, headers),
  ]);

  /*
   * 対戦の集計の一部か、順位のプリセットが引けなかったときは、どちらのカードも出さない。
   * 欠けたまま数えると、全勝や入賞が実際より少ない数で「確かな数字」として出る
   * (優勝のタグを持つ人に「全勝した大会は N 回」の面が出る、など)。開き直せば出る。
   */
  if (!complete || !placementTags) {
    console.error("skipped memorable events and trophies for the year report: incomplete data", {
      summaries: complete,
      placementTags: Boolean(placementTags),
    });
    return { events: [], trophies: null };
  }

  // 記録が1件も無くても、公式結果の入賞だけでまとめは作れる(記録を付けていない大会の入賞)
  const trophies = buildYearTrophies(records, summaries, placementTags, officialPlacements);
  if (records.length === 0) return { events: [], trophies };

  // 公式結果の順位を、思い出の大会にも出す(タグを付けていないシティリーグの入賞を拾う)
  const officialByEvent = new Map<number, OfficialEventPlacement>();
  for (const { officialEventId, rank } of officialPlacements) {
    const style = placementStyle(rank, placementTags);
    const current = officialByEvent.get(officialEventId);
    if (style && (!current || rank < current.rank)) {
      officialByEvent.set(officialEventId, { rank, ...style });
    }
  }

  const candidates = pickEventCandidates(
    records,
    summaries,
    placementTags.map((tag) => tag.id),
    {
      starRecordIds: new Set(starRecords.flat().map((record) => record.data.id)),
      officialPlacements: officialByEvent,
    },
  );
  const resolved = (
    await Promise.all(candidates.map((candidate) => resolveEvent(candidate, headers)))
  ).filter((event): event is ResolvedEvent => event !== null);

  const events = rankMemorableEvents(resolved).map((event) => ({
    record_id: event.recordId,
    event_date: event.eventDate,
    title: event.title,
    type_label: event.typeLabel,
    venue_label: event.venueLabel,
    icon_url: event.iconUrl,
    star: STAR_KINDS.has(event.kind),
    wins: event.wins,
    losses: event.losses,
    draws: event.draws,
    placement: event.placement,
  }));

  return { events, trophies };
}

/*
 * そのデッキのレシピとして出すバージョンのデッキコード。
 *   1. その年にいちばん多く対戦したバージョン(yearDeckCodeId。その年の記録から選んだもの)
 *   2. 引けなければ、全期間でいちばん多く対戦したバージョン
 *   3. それも無ければ最新のバージョン
 * どれも無ければ null(レシピのカードを出さない)。
 */
async function fetchDeckListCode(
  userId: string,
  deckId: string,
  headers: HeadersInit,
  yearDeckCodeId: string | undefined,
): Promise<string | null> {
  if (yearDeckCodeId) {
    const deckCode = await getOptional<DeckCodeType>(
      "deck code",
      upstreamUrl`/api/v1beta/deckcodes/${yearDeckCodeId}`,
      headers,
    );
    if (deckCode?.code) return deckCode.code;
  }

  const query = new URLSearchParams({ deck_id: deckId, exclude_default_matches: "true" });
  const usage = await getOptional<DeckCodeUsageStatType>(
    "deck code usage",
    upstreamUrl`/api/v1beta/users/${userId}/deck_code_usage?${query}`,
    headers,
  );

  // 同じ対戦数なら先に返ったものを残す
  const mostUsed = [...(usage?.deck_codes ?? [])]
    .filter((item) => item.deck_code_id && item.count > 0)
    .sort((a, b) => b.count - a.count)[0];
  if (mostUsed) {
    const deckCode = await getOptional<DeckCodeType>(
      "deck code",
      upstreamUrl`/api/v1beta/deckcodes/${mostUsed.deck_code_id}`,
      headers,
    );
    if (deckCode?.code) return deckCode.code;
  }

  const deck = await getOptional<DeckGetByIdResponseType>(
    "deck",
    upstreamUrl`/api/v1beta/decks/${deckId}`,
    headers,
  );
  return deck?.latest_deck_code?.code || null;
}

async function fetchDeckLists(
  userId: string,
  year: string,
  headers: HeadersInit,
  yearRecords: Promise<YearRecords>,
): Promise<YearDeckListType[]> {
  // 相棒デッキのカードと同じ条件(不戦勝・不戦敗を外す、1デッキ1行)で、その年に多く使ったデッキを引く
  const query = new URLSearchParams({ year, exclude_default_matches: "true" });
  const [usage, yearDeckCodeIds] = await Promise.all([
    getOptional<DeckUsageStatType>(
      "deck usage",
      upstreamUrl`/api/v1beta/users/${userId}/deck_usage?${query}`,
      headers,
    ),
    // その年の記録が引けなければ、全期間の集計から選ぶ(fetchDeckListCode の 2)
    yearRecords.then(
      ({ records, summaries }) => pickYearDeckCodeIds(records, summaries),
      () => new Map<string, string>(),
    ),
  ]);

  const deckIds = [...(usage?.decks ?? [])]
    .filter((deck) => deck.deck_id && deck.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, DECK_LIST_LIMIT)
    .map((deck) => deck.deck_id);

  const codes = await Promise.all(
    deckIds.map((deckId) =>
      fetchDeckListCode(userId, deckId, headers, yearDeckCodeIds.get(deckId)),
    ),
  );

  return deckIds.flatMap((deckId, index) => {
    const code = codes[index];
    return code ? [{ deck_id: deckId, code }] : [];
  });
}

export async function fetchYearReportExtras(
  userId: string,
  year: string,
): Promise<YearReportExtrasType> {
  const headers = authHeaders(signUpstreamToken(userId, { expiresIn: TOKEN_EXPIRES_IN }));

  // その年の記録と対戦の集計は、両方が使うので1回だけ引く
  const yearRecords = fetchYearRecordsWithSummaries(year, headers);

  // 片方が失敗しても、もう片方は返す
  const [{ events, trophies }, deckLists] = await Promise.all([
    fetchEventsAndTrophies(year, headers, yearRecords).catch((error): EventsAndTrophies => {
      console.error("failed to build memorable events for the year report", error);
      return { events: [], trophies: null };
    }),
    fetchDeckLists(userId, year, headers, yearRecords).catch((error) => {
      console.error("failed to build deck lists for the year report", error);
      return [];
    }),
  ]);

  return { year, events, deck_lists: deckLists, trophies };
}
