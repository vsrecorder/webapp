import { OfficialEventType } from "@app/types/official_event";
import {
  CityleagueEventRef,
  CityleagueTerm,
  findTermByDate,
  getAllCityleagueEventRefs,
} from "@app/utils/cityleague";
import { toDateParam } from "@app/utils/cityleagueDate";
import {
  CityleagueDateLabel,
  packCityleagueDates,
  PackedCityleagueDates,
} from "@app/utils/cityleagueDateSkeletonHint";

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
