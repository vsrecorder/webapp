import { headers } from "next/headers";

import { OfficialEventType } from "@app/types/official_event";
import {
  CityleagueEventRef,
  CityleagueTerm,
  findTermByDate,
  formatTermRange,
  getAllCityleagueEventRefs,
  getCityleagueSeasons,
  getEnvironments,
} from "@app/utils/cityleague";
import {
  dateParamToMonthKey,
  parseDateParam,
  parseMonthKey,
  toDateParam,
} from "@app/utils/cityleagueDate";
import {
  CityleagueDateHint,
  CityleagueDateLabel,
  packCityleagueDates,
  PackedCityleagueDates,
  unpackCityleagueDate,
} from "@app/utils/cityleagueDateSkeletonHint";
import { CityleagueHubHint, summarizeCityleagueHub } from "@app/utils/cityleagueHubSkeletonHint";
import { withinLimit } from "@app/utils/withinLimit";

// 骨格の手がかり(cityleagueDateSkeletonHint・cityleagueHubSkeletonHint)を作るための形にする
export function toCityleagueDateRefs(refs: CityleagueEventRef[]) {
  return refs.map((ref) => ({ ...ref, dateParam: toDateParam(ref.date) }));
}

// 大会名の末尾に「オープンリーグ」が付いているシーズン(これ以外の大会名は、シーズン名と同じ)
const SEASON_IDS_WITH_LEAGUE = ["2023s1", "2023s2"];

// 大会そのものを引いていない画面で、開催日から大会名と環境名を決める
export function cityleagueDateLabel(
  seasons: CityleagueTerm[],
  environments: CityleagueTerm[],
  dateParam: string,
): CityleagueDateLabel {
  const season = findTermByDate(seasons, dateParam);

  return {
    title:
      season &&
      (SEASON_IDS_WITH_LEAGUE.includes(season.id) ? `${season.title} オープンリーグ` : season.title),
    environment: findTermByDate(environments, dateParam)?.title,
  };
}

/*
 * 大会のリンクの一覧(CityleagueEventLinkList)から開催日ページへ進むときの手がかり。
 *
 * 一覧の並びは開催日ページのカードの並びと違い、件数で切った一覧では末尾の日が途中までしか
 * 載っていない。日ごとの大会数と先頭の会場は、結果のある全大会から求める。
 * 付随する情報なので、取れなくても一覧は出す(骨格が、件数の分からない形になるだけ)。
 */
export async function getCityleagueDateHints(
  events: OfficialEventType[],
): Promise<PackedCityleagueDates> {
  const refs = await getAllCityleagueEventRefs().catch(() => []);

  const labelByDate = new Map(
    events.map((event) => [
      toDateParam(event.date),
      { title: event.title, environment: event.environment_title },
    ]),
  );

  return packCityleagueDates(
    toCityleagueDateRefs(refs).filter((ref) => labelByDate.has(ref.dateParam)),
    (dateParam) => labelByDate.get(dateParam) ?? {},
  );
}

type DateRefs = ReturnType<typeof toCityleagueDateRefs>;

// シーズン・環境のページの手がかり
export function cityleagueTermHint(refs: DateRefs, term: CityleagueTerm): CityleagueHubHint {
  const from = toDateParam(term.from_date);
  const to = toDateParam(term.to_date);

  return {
    title: term.title,
    subtitle: formatTermRange(term),
    ...summarizeCityleagueHub(refs.filter((ref) => from <= ref.dateParam && ref.dateParam <= to)),
  };
}

// 開催月のページの手がかり
export function cityleagueMonthHint(refs: DateRefs, monthKey: string): CityleagueHubHint {
  return summarizeCityleagueHub(
    refs.filter((ref) => dateParamToMonthKey(ref.dateParam) === monthKey),
  );
}

/*
 * ここから下は、ページを URL から直接開いた・再読み込みしたときの手がかり。
 *
 * 画面の中のリンクから開くときは押した画面が分かっているが、ページごと開き直したときは何も
 * 覚えていない。骨格(loading.tsx)は page の取得を待たずに出るので、その外側の layout.tsx で取る。
 */
export const DIRECT_OPEN_HINT_TIMEOUT_MS = 500;

/*
 * 取るのは、ブラウザがページごと開くときだけ。画面の中の移動や先読みで取ると、骨格が出るのが遅くなる。
 * Sec-Fetch-Dest を送らない古いブラウザやクローラでは取らず、骨格は既定の形になる。
 *
 * 取り終えるまで最初の表示が待つので、上限を短くする。どれも page が使うのと同じ応答から
 * 作れるので、上流への問い合わせは増えない。
 */
export async function hintForDirectOpen<T>(
  getHint: () => Promise<T | undefined>,
): Promise<T | undefined> {
  if ((await headers()).get("sec-fetch-dest") !== "document") return undefined;

  return withinLimit(getHint(), AbortSignal.timeout(DIRECT_OPEN_HINT_TIMEOUT_MS));
}

export async function getCityleagueDateHint(date: string): Promise<CityleagueDateHint | undefined> {
  const dateParam = parseDateParam(date);
  if (!dateParam) return undefined;

  const [refs, seasons, environments] = await Promise.all([
    getAllCityleagueEventRefs(),
    getCityleagueSeasons(),
    getEnvironments(),
  ]);

  return unpackCityleagueDate(
    packCityleagueDates(
      toCityleagueDateRefs(refs).filter((ref) => ref.dateParam === dateParam),
      () => cityleagueDateLabel(seasons, environments, dateParam),
    ),
    dateParam,
  );
}

export async function getCityleagueMonthHint(
  month: string,
): Promise<CityleagueHubHint | undefined> {
  const monthKey = parseMonthKey(month);
  if (!monthKey) return undefined;

  return cityleagueMonthHint(toCityleagueDateRefs(await getAllCityleagueEventRefs()), monthKey);
}

async function getTermHint(
  id: string,
  getTerms: () => Promise<CityleagueTerm[]>,
): Promise<CityleagueHubHint | undefined> {
  const [terms, refs] = await Promise.all([getTerms(), getAllCityleagueEventRefs()]);
  const term = terms.find((candidate) => candidate.id === id);

  return term && cityleagueTermHint(toCityleagueDateRefs(refs), term);
}

export function getCityleagueSeasonHint(id: string): Promise<CityleagueHubHint | undefined> {
  return getTermHint(id, getCityleagueSeasons);
}

export function getCityleagueEnvironmentHint(id: string): Promise<CityleagueHubHint | undefined> {
  return getTermHint(id, getEnvironments);
}
