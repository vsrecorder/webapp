import { Suspense } from "react";

import CityleagueHubHintLoader from "@app/components/organisms/Cityleague/CityleagueHubHintLoader";

import { ChampionsleagueScheduleType } from "@app/types/championsleague_schedule";
import { getChampionsleagueDescriptions } from "@app/utils/championsleagueDescriptionServer";

type Props = {
  // この画面からリンクしている大会
  schedules: ChampionsleagueScheduleType[];
};

async function Descriptions({ schedules }: Props) {
  const descriptions = await getChampionsleagueDescriptions(schedules);

  return (
    <CityleagueHubHintLoader
      hubs={Object.fromEntries(
        Object.entries(descriptions).map(([id, description]) => [
          `/cityleague_results/championsleagues/${id}`,
          { description },
        ]),
      )}
    />
  );
}

/*
 * 大会ページの要約文を、押される前に手がかりとして配っておく(画面には何も出さない)。
 *
 * 大会ごとに結果とデッキを引くので、リンクの一覧を待たせないよう後から流す。
 * 届く前に押されたときは、骨格が代表的な長さの文で組まれるだけ。
 */
export default function ChampionsleagueDescriptionHints({ schedules }: Props) {
  return (
    <Suspense fallback={null}>
      <Descriptions schedules={schedules} />
    </Suspense>
  );
}
