import BackLink from "@app/components/molecules/BackLink";
import PinnedBar from "@app/components/molecules/PinnedBar";
import {
  ChampionsleagueEventHeadingCard,
  ChampionsleagueLeagueHeaderCard,
  ChampionsleagueRankHeading,
} from "@app/components/organisms/Championsleague/ChampionsleagueLeagueParts";
import { CHAMPIONSLEAGUE_RESULT_BAR_CLASS } from "@app/components/organisms/Championsleague/championsleagueResultBar";
import CityleagueResultCardSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultCardSkeleton";

import { ChampionsleagueLeagueView } from "@app/utils/championsleagueLeagueSkeletonHint";
import { buildRankSections } from "@app/utils/cityleagueRank";

type Props = {
  // 大会ページのパス(戻るリンクの先)
  schedulePath: string;
  view: ChampionsleagueLeagueView;
  // 入賞カードにデッキの種類の行を取るか(2027 シーズン以降の大会だけ)
  withDeckArchetype: boolean;
};

/*
 * 大型大会の区分ページの骨格のうち、区分のことが分かっているときの形。
 *
 * 入賞カード以外は実体(ChampionsleagueResultByLeague)と同じ部品に同じ中身を入れ、棒にするのは
 * 入賞カードだけ。押せるものを含むので、全体を inert にする。
 */
export default function ChampionsleagueLeagueSkeleton({
  schedulePath,
  view,
  withDeckArchetype,
}: Props) {
  const hasMultipleEvents = view.events.length > 1;

  return (
    <div className="flex flex-col gap-3 pb-3" inert>
      <PinnedBar className={CHAMPIONSLEAGUE_RESULT_BAR_CLASS}>
        <div className="min-w-0">
          <BackLink href={schedulePath} label={view.scheduleTitle} />
        </div>
      </PinnedBar>

      <ChampionsleagueLeagueHeaderCard view={view} skeleton />

      {view.events.map((event, eventIndex) => (
        <div
          key={event.officialEventId}
          className={`flex flex-col gap-2 ${eventIndex === 0 ? "pt-2" : "pt-10"}`}
        >
          <ChampionsleagueEventHeadingCard event={event} emphasized={hasMultipleEvents} skeleton />

          {buildRankSections(event.ranks.map((rank) => ({ rank }))).map((section) => (
            <section key={section.key} className="flex flex-col gap-2">
              <ChampionsleagueRankHeading section={section} eventLabel={event.label} skeleton />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {section.results.map((result, index) => (
                  <CityleagueResultCardSkeleton
                    key={index}
                    showRankLabel={false}
                    withDeckArchetype={withDeckArchetype}
                    rank={result.rank}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ))}
    </div>
  );
}
