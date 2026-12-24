import Link from "next/link";

import { LuChevronRight, LuCrown, LuTrophy } from "react-icons/lu";

import ChampionsleagueDescriptionHints from "@app/components/organisms/Championsleague/ChampionsleagueDescriptionHints";
import ChampionsleagueLeagueHints from "@app/components/organisms/Championsleague/ChampionsleagueLeagueHints";
import CityleagueHubHintLoader from "@app/components/organisms/Cityleague/CityleagueHubHintLoader";

import { ChampionsleagueScheduleType } from "@app/types/championsleague_schedule";
import {
  championsleagueHubHints,
  championsleagueLeagueTitle,
  formatLeagueDates,
  getChampionsleagueEventRefs,
  groupEventsByLeagueType,
} from "@app/utils/championsleague";

type Props = {
  schedule: ChampionsleagueScheduleType;
  // いま開いている区分。一覧からは除く。
  leagueType: number;
};

// 区分ページ同士を横に繋ぐセクション。
//
// 区分ごとにページを分けた結果、同じ大会の他区分へは大会ページを経由しないと
// 辿れなくなる。ここで直接リンクすることで、読者もクローラも1ホップで移動できる。
export default async function ChampionsleagueLeagueRelatedSection({
  schedule,
  leagueType,
}: Props) {
  // 関連リンクは本文の付随物なので、取得に失敗してもページ本体は出す
  // （getJson は障害時に例外を投げる）。
  const events = await getChampionsleagueEventRefs().catch(() => []);

  // 区分ページは区分に1つなので、1日目/2日目が別イベントの区分も1行にまとめる。
  const groups = groupEventsByLeagueType(
    events.filter((event) => event.championsleague_schedule_id === schedule.id),
  );
  const siblings = groups.filter(
    (group) => group.leagueType !== leagueType && group.slug !== "",
  );
  const leagueDays = groups.map((group) => group.events.length);

  const scheduleTitle = schedule.title.trim();

  return (
    <section className="flex flex-col gap-4 pt-6 pb-2">
      {/* 大会ページの骨格の手がかり。大会ページへは、ここのほかに画面の上の戻るリンクからも進む */}
      {groups.length > 0 && (
        <CityleagueHubHintLoader
          hubs={championsleagueHubHints([
            { schedule, leagueCount: groups.length, leagueDays },
          ])}
        />
      )}
      <ChampionsleagueDescriptionHints schedules={[schedule]} />
      {/* 「他のリーグ区分」から進む先の骨格の手がかり */}
      {siblings.length > 0 && <ChampionsleagueLeagueHints schedule={schedule} />}

      {siblings.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="px-0.5 font-bold text-small text-default-700">
            {scheduleTitle}の他のリーグ区分
          </h2>

          <ul className="flex flex-col divide-y divide-default-100 overflow-hidden rounded-2xl border border-default-100 bg-content1">
            {siblings.map((group) => (
              <li key={group.leagueType}>
                <Link
                  href={`/cityleague_results/championsleagues/${schedule.id}/${group.slug}`}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-default-50"
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate font-bold text-small">
                      {championsleagueLeagueTitle(group.leagueType)}リーグ
                    </span>
                    <span className="text-tiny text-default-400">
                      {formatLeagueDates(group.events.map((event) => event.date))}
                    </span>
                  </span>
                  <LuChevronRight className="shrink-0 text-default-300" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <h2 className="px-0.5 font-bold text-small text-default-700">
          まとめて結果を見る
        </h2>

        {/* 縦に1つずつ並べる。横に流すと2つ目が右端まで伸び、右下のフローティングボタン
            (トップへ戻る)に重なって押せなくなる。左寄せ・中身の幅なので右側は空く */}
        <nav className="flex flex-col items-start gap-2">
          <Link
            href={`/cityleague_results/championsleagues/${schedule.id}`}
            className="flex items-center gap-1 rounded-full border border-default-200 bg-content1 px-2.5 py-1 font-bold text-tiny text-default-600 hover:bg-default-100"
          >
            <LuCrown className="h-3 w-3 shrink-0 text-primary" />
            <span>{scheduleTitle}</span>
          </Link>
          <Link
            href="/cityleague_results/championsleagues"
            className="flex items-center gap-1 rounded-full border border-default-200 bg-content1 px-2.5 py-1 font-bold text-tiny text-default-600 hover:bg-default-100"
          >
            <LuTrophy className="h-3 w-3 shrink-0 text-primary" />
            <span>大型大会の結果一覧</span>
          </Link>
        </nav>
      </div>
    </section>
  );
}
