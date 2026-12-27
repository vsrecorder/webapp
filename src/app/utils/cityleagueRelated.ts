import { OfficialEventType } from "@app/types/official_event";
import { toDateParam } from "@app/utils/cityleagueDate";

/*
 * 個別ページ(/cityleague_results/[id])の末尾に並べる「関連する大会」の選び方。
 *
 * 以前は「同じ月の先頭 20 件」を全ページが並べていた。月に 340 件あっても、どのページも
 * 同じ 20 件(その月の最後の開催日の先頭)を指すので、個別ページどうしのリンクを受けるのは
 * 月ごとにその約 20 件だけだった(2026-12-27 の本番の実測で、個別ページ 8,775 件のうち約 9%)。
 * 残りの 9 割は、他の個別ページからは 1 本もリンクされていなかった。
 *
 * ここでは大会ごとに違う「近い大会」を選ぶ。どの大会もほぼ同じ本数のリンクを受け、
 * 並ぶのもその大会に関係の深いもの(同じ日の他会場・同じ都道府県の前後の大会)になる。
 *
 * 取得を伴わない純粋な関数だけを置く(渡すのは、その月の結果が登録済みの大会の一覧)。
 */

// 同じ日の他会場を何件並べるか。1 日に 20〜30 会場あるので、全部は並べない
// (全部を見るための「◯日の結果」へのリンクは、すぐ下にある)。
// 合わせて 16 件。多すぎるとページ末尾がリンクの壁になるので、見渡せる程度に留める
export const RELATED_SAME_DATE_LIMIT = 10;

// 同じ都道府県の大会を何件並べるか
export const RELATED_SAME_PREFECTURE_LIMIT = 6;

export type RelatedCityleagueEvents = {
  // 同じ日に開催された他会場
  sameDate: OfficialEventType[];
  // 同じ月に同じ都道府県で開催された大会(開催日の近い順)
  samePrefecture: OfficialEventType[];
};

/*
 * 輪に並べたときの、自分の次から limit 件。
 *
 * 同じ日の大会はどれも「同じくらい近い」ので、決まった順(ID 順)の先頭から取ると、
 * また同じ数件にリンクが集まる。輪にして自分の次から取れば、どの大会もちょうど
 * limit 件から指される(その日の大会が limit 件より多いとき)。
 */
function takeAround<T extends { id: number }>(
  ring: T[],
  selfId: number,
  limit: number,
): T[] {
  const sorted = [...ring].sort((a, b) => a.id - b.id);
  // 自分より ID が大きい最初の大会から始める(自分は ring に入っていない)
  const start = sorted.findIndex((item) => item.id > selfId);
  const from = start === -1 ? 0 : start;

  return [...sorted.slice(from), ...sorted.slice(0, from)].slice(0, limit);
}

/*
 * 時系列に並べたときの、自分の前後から近い順に limit 件(次・前・次の次・前の前 …)。
 *
 * 片側が尽きたら、もう片側から取り続ける。
 */
function takeNearest<T>(before: T[], after: T[], limit: number): T[] {
  const picked: T[] = [];

  for (let i = 0; picked.length < limit && (i < before.length || i < after.length); i++) {
    if (i < after.length) picked.push(after[i]);
    if (picked.length < limit && i < before.length) picked.push(before[i]);
  }

  return picked;
}

export function pickRelatedCityleagueEvents(
  event: OfficialEventType,
  // event と同じ月の、結果が登録済みの大会(event 自身を含んでいてよい)
  monthEvents: OfficialEventType[],
): RelatedCityleagueEvents {
  const dateParam = toDateParam(event.date);
  const others = monthEvents.filter((other) => other.id !== event.id);

  /*
   * 同じ都道府県の大会。開催日(同じ日なら ID)の順に 1 列に並べ、自分の位置の前後から取る。
   * 同じ日の同じ都道府県の大会もここに入れる(下の「同じ日」からは外す)。
   */
  const orderKey = (target: OfficialEventType) =>
    `${toDateParam(target.date)}/${String(target.id).padStart(12, "0")}`;
  const selfKey = orderKey(event);
  const inPrefecture = others
    .filter((other) => other.prefecture_name === event.prefecture_name)
    .sort((a, b) => orderKey(a).localeCompare(orderKey(b)));

  const samePrefecture = takeNearest(
    // 自分より前の大会は、近い順(新しい順)に並べ直す
    inPrefecture.filter((other) => orderKey(other) < selfKey).reverse(),
    inPrefecture.filter((other) => orderKey(other) > selfKey),
    RELATED_SAME_PREFECTURE_LIMIT,
  );

  const pickedIds = new Set(samePrefecture.map((picked) => picked.id));

  const sameDate = takeAround(
    others.filter(
      (other) => toDateParam(other.date) === dateParam && !pickedIds.has(other.id),
    ),
    event.id,
    RELATED_SAME_DATE_LIMIT,
  );

  return { sameDate, samePrefecture };
}
