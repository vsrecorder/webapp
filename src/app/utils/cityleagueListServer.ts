import { cache } from "react";

import {
  CityleagueResultGetResponseType,
  CityleagueResultType,
} from "@app/types/cityleague_result";
import { CityleagueScheduleType } from "@app/types/cityleague_schedule";
import { DeckArchetypeMap } from "@app/types/deck_archetype";
import { OfficialEventListItemType } from "@app/types/official_event";
import {
  buildSearchDates,
  resolveSearchStartDate,
  shiftDateString,
} from "@app/utils/cityleagueListPage";
import { isCityleagueListRank } from "@app/utils/cityleagueRank";
import { LIST_REVALIDATE_SECONDS, NO_STORE, getJson } from "@app/utils/coreApi";
import { todayJSTDateString, toJSTDateString } from "@app/utils/date";
import {
  getRecentDeckArchetypes,
  pickRecentDeckArchetypes,
} from "@app/utils/cityleagueAwaitingServer";
import {
  collectListedDeckCodes,
  isHiddenWhileAwaiting,
  isWithinDeckArchetypeWait,
} from "@app/utils/deckArchetype";
import { getDeckArchetypesByCodes } from "@app/utils/deckArchetypeServer";
import { getOfficialEventList } from "@app/utils/officialEventListServer";

/*
 * シティリーグ結果一覧(/cityleague_results)の1ページ目を、サーバ側で組み立てる。
 *
 * これまで一覧はブラウザ側だけで取っていた。マウント後に
 * スケジュール → (開催期間外ならスケジュール全件) → 結果 → その日の公式イベント
 * と**直列に4段**往復するため、本番相当の実測(モバイル・CPU4倍)では
 * ハイドレーション完了が 1.6 秒、最初のカードが出るのが 2.9 秒だった
 * (API 自体の合計は 380ms で、待ちの大半は往復の直列と JS の実行)。
 * 記録一覧・デッキ一覧・ダッシュボードと同じく、ここで取って HTML に載せる。
 *
 * 一覧の中身は利用者によらず全員同じなので、スケジュールと公式イベントは Data Cache に載る
 * (getJson / getOfficialEventList はどちらも force-cache + 5分)。結果だけは新着が
 * 古く見えないよう毎回取る(getResultsByDate)。
 *
 * 取得に失敗したら null を返す。ページはこれまでどおりブラウザ側が取り直すので、
 * 一覧が出なくなることはない(遅くなるだけ)。
 */

/*
 * リーグ区分(オープン/シニア/ジュニア)によらない、一覧共通の状況。
 *
 * スケジュールは league_type で変わらないので、タブを切り替えて初めて開いたときに
 * 取り直す必要が無い。1タブぶんの初期データしか無くても、これは全タブへ配る。
 */
export type CityleagueScheduleContext = {
  // 表示中のスケジュール(開催期間)。該当が無ければ null
  schedule: CityleagueScheduleType | null;
  /*
   * 開催期間中か。
   *
   * 「今日」の判定をサーバとブラウザの両方で行うと、日付が変わる瞬間に食い違って
   * ハイドレーションがずれる。サーバで判定した結果をそのまま使う。
   */
  isOngoing: boolean;
  // 結果を遡り始める暦日("YYYY-MM-DD")。スケジュールの最終日と今日の早い方、引けなければ今日
  startDate: string;
};

export type CityleagueListInitialData = CityleagueScheduleContext & {
  /*
   * 1ページ目(結果が登録されている直近1日ぶん)。
   * デッキ分類がまだ揃わない大会(cityleagueAwaitingServer の判定)は含めない。
   * その日の大会が全部そうなら、さらに前の日を1ページ目にする
   */
  results: CityleagueResultType[];
  /*
   * その日の公式イベント。カードが店舗名・都道府県・リーグ区分に使う。
   *
   * Map ではなく配列で持つのは、サーバコンポーネントからクライアントへ渡す値は
   * JSON 化できる必要があるため(受け取った側で Map に組み直す)。
   */
  events: OfficialEventListItemType[];
  /*
   * その日の入賞デッキの種類(バトラボのデッキ分類)。一覧に載る入賞(8位まで)のデッキコードで
   * まとめて引いたもの。取れなかったデッキは含まれず、カードは種類の行を出さない。
   */
  deckArchetypes: DeckArchetypeMap;
  // 続きを読むときの起点("YYYY-MM-DD")。1ページ目に採用した日の前日
  nextFromDate: string;
  hasMore: boolean;
};

// 開催中のスケジュール。無ければ、既に終わったもののうち最も新しいもの
async function getCurrentOrLatestSchedule(
  today: string,
): Promise<CityleagueScheduleType | null> {
  const ongoing = await getJson<CityleagueScheduleType>(
    `/api/v1beta/cityleague_schedules?date=${today}`,
    LIST_REVALIDATE_SECONDS,
  );

  if (ongoing?.id) return ongoing;

  const all = await getJson<CityleagueScheduleType[]>(
    `/api/v1beta/cityleague_schedules`,
    LIST_REVALIDATE_SECONDS,
  );

  const past = (all ?? [])
    .filter((schedule) => toJSTDateString(schedule.to_date) < today)
    .sort((a, b) => (toJSTDateString(a.to_date) < toJSTDateString(b.to_date) ? 1 : -1));

  return past[0] ?? null;
}

/*
 * 結果は Data Cache を通さず毎回取る。
 *
 * 一覧はマウント直後に先頭の日を BFF(no-store)で取り直す(cityleagueListRefresh)。
 * ここが 5 分キャッシュだと、その間に登録された結果がサーバ描画には無く、
 * 「直近の結果が一瞬出てから最新が差し込まれる」見え方になっていた。
 * しかも期限切れ後の最初の1回はまだ古い値を返す(裏で更新する)ので、見る人が少ない
 * 時間帯ほど古さは 5 分を超える。取り直しと同じ鮮度にそろえれば、取り直しは差分なしで
 * 何も描き直さない(mergeHeadResults が null を返す)。
 *
 * 1ページ目はほぼ1日目で当たるので、上流への往復は1表示あたり1本程度。
 */
async function getResultsByDate(
  leagueType: number,
  date: string,
): Promise<CityleagueResultType[]> {
  const ret = await getJson<CityleagueResultGetResponseType>(
    `/api/v1beta/cityleague_results?league_type=${leagueType}&from_date=${date}&to_date=${date}`,
    NO_STORE,
  );

  return ret?.count ? ret.event_results : [];
}

/*
 * 一覧に載る入賞(8 位まで)だけを残す。
 *
 * 上流は 1 大会につきベスト 16 まで返すが、一覧のカードが描くのは 8 位までで、9 位以下は
 * 個別ページで見せる(utils/cityleagueRank)。この値はクライアント部品の props として HTML に
 * 載るので、使わない半分まで送ると、1 日 40 大会で入賞 320 人ぶん(約 55KB)が余計になる。
 * ブラウザが後から取る分(BFF)は 16 位まで返るが、カードは同じ線で区切るので見た目は変わらない。
 *
 * 落とした人数は添えておく。個別ページへ進んだとき、骨格の枚数と「入賞 16名」を実体に
 * 合わせるため(utils/cityleagueResultSkeletonHint)。
 */
function withListedRanksOnly(result: CityleagueResultType): CityleagueResultType {
  const results = result.results ?? [];
  const unlisted = results.filter((entry) => !isCityleagueListRank(entry.rank));

  return {
    ...result,
    results: results.filter((entry) => isCityleagueListRank(entry.rank)),
    unlisted: {
      count: unlisted.length,
      deck_code_count: unlisted.filter((entry) => !!entry.deck_code).length,
    },
  };
}

export const getCityleagueListInitialData = cache(
  async function getCityleagueListInitialData(
    leagueType: number,
  ): Promise<CityleagueListInitialData | null> {
    try {
      const today = todayJSTDateString();
      const schedule = await getCurrentOrLatestSchedule(today);

      const scheduleFromDate = schedule ? toJSTDateString(schedule.from_date) : null;
      const isOngoing = schedule
        ? scheduleFromDate! <= today && today <= toJSTDateString(schedule.to_date)
        : false;

      // 起点はスケジュールの最終日と今日の早い方(開催中は今日から。理由は resolveSearchStartDate)。
      // スケジュールが引けなかったときは今日から遡る
      const startDate = resolveSearchStartDate(
        schedule ? toJSTDateString(schedule.to_date) : null,
        today,
      );

      /*
       * 結果が登録されている最初の日を探す。
       *
       * デッキ分類(バトラボ)がまだ揃わない大会は出さないので、その日の大会が全部そうなら
       * 結果が無い日と同じく前の日へ進む(開催日の夕方、最初の数大会が登録された直後など)。
       * 出さなかった大会は、一覧が上端を取り直したときに分類が揃っていれば差し込まれる。
       *
       * 並列に14日ぶん投げると上流への往復が常に14本になる。ここは1日目で当たることが
       * ほとんど(スケジュールの最終日は開催日)で、外れても上流は p50 15ms なので、
       * 素直に近い日から順に見る。
       */
      for (const date of buildSearchDates(startDate, scheduleFromDate)) {
        const results = await getResultsByDate(leagueType, date);

        if (results.length === 0) continue;

        // カードが使う店舗名などは日単位の一覧でまとめて取る(カードごとの取得を避ける)。
        // 取れなくてもカード側に個別取得のフォールバックがあるので、結果は返す。
        // デッキの種類(バトラボ)も同じく 1 日ぶんをまとめて引き、取れなければ行が無いだけにする。
        // 直近(今日・昨日)の日は、出すかどうかと種類をサーバの判定 1 枚から取る(ハブ・個別ページと
        // 食い違わないように。cityleagueAwaitingServer)。判定が無ければ何も隠さず、種類だけを引く
        const isRecent = isWithinDeckArchetypeWait(date, today);
        const fetchDecks = () =>
          getDeckArchetypesByCodes(collectListedDeckCodes(results)).catch(
            (): DeckArchetypeMap => ({}),
          );
        const [events, snapshot, olderDecks] = await Promise.all([
          getOfficialEventList("2", String(leagueType), date)
            .then((res) => res.official_events ?? [])
            .catch(() => []),
          isRecent ? getRecentDeckArchetypes() : Promise.resolve(null),
          isRecent ? Promise.resolve(null) : fetchDecks(),
        ]);
        const recent = snapshot ? pickRecentDeckArchetypes(snapshot, { leagueType, date }) : null;

        const readyResults = results.filter(
          (result) => !isHiddenWhileAwaiting(result.official_event_id, result.date, recent),
        );

        if (readyResults.length === 0) continue;

        const deckArchetypes = recent?.decks ?? olderDecks ?? (await fetchDecks());

        return {
          schedule,
          isOngoing,
          startDate,
          results: readyResults.map(withListedRanksOnly),
          events,
          deckArchetypes,
          nextFromDate: shiftDateString(date, -1),
          hasMore: true,
        };
      }

      // 遡り切っても結果が無い = このシーズンにはもう出すものが無い
      return {
        schedule,
        isOngoing,
        startDate,
        results: [],
        events: [],
        deckArchetypes: {},
        nextFromDate: startDate,
        hasMore: false,
      };
    } catch (error) {
      console.error("failed to build the cityleague results initial data", error);

      return null;
    }
  },
);
