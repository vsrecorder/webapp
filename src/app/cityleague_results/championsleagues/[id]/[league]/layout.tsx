import { ChampionsleagueLeagueHintProvider } from "@app/components/organisms/Championsleague/ChampionsleagueLeagueHintProvider";
import { getChampionsleagueLeagueView } from "@app/utils/championsleagueLeagueServer";
import { hintForDirectOpen } from "@app/utils/cityleagueSkeletonHintServer";

type Props = {
  children: React.ReactNode;
  params: Promise<{ id: string; league: string }>;
};

// 骨格(loading.tsx)より外側で、URL から直接開いたときの手がかりを用意する(hintForDirectOpen)
export default async function ChampionsleagueLeagueLayout({ children, params }: Props) {
  const { id, league } = await params;
  const hint = await hintForDirectOpen(() => getChampionsleagueLeagueView(id, league));

  return (
    <ChampionsleagueLeagueHintProvider
      href={`/cityleague_results/championsleagues/${id}/${league}`}
      hint={hint}
    >
      {children}
    </ChampionsleagueLeagueHintProvider>
  );
}
