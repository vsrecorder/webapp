import { Suspense } from "react";

import { ChampionsleagueLeagueHintLoader } from "@app/components/organisms/Championsleague/ChampionsleagueLeagueHintProvider";

import { ChampionsleagueScheduleType } from "@app/types/championsleague_schedule";
import { getChampionsleagueLeagueViews } from "@app/utils/championsleagueLeagueServer";

type Props = {
  // この画面から、その区分ページへリンクしている大会
  schedule: ChampionsleagueScheduleType;
};

async function Views({ schedule }: Props) {
  // 見た目を寄せるためだけのものなので、取れなくても画面は出す
  const views = await getChampionsleagueLeagueViews(schedule).catch(() => ({}));

  return <ChampionsleagueLeagueHintLoader views={views} />;
}

/*
 * 区分ページの骨格の手がかりを、押される前に配っておく(画面には何も出さない)。
 *
 * リンクの一覧を待たせないよう後から流す。届く前に押されたときは、骨格が何も分からない形で
 * 組まれるだけ。
 */
export default function ChampionsleagueLeagueHints({ schedule }: Props) {
  return (
    <Suspense fallback={null}>
      <Views schedule={schedule} />
    </Suspense>
  );
}
