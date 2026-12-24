import { CityleagueHubHintProvider } from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";
import { getChampionsleagueHint } from "@app/utils/championsleagueDescriptionServer";
import { hintForDirectOpen } from "@app/utils/cityleagueSkeletonHintServer";

type Props = {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
};

// 骨格(loading.tsx)より外側で、URL から直接開いたときの手がかりを用意する(hintForDirectOpen)
// (index) グループに置くのは、区分ごとのページ([league])に効かせないため
export default async function ChampionsleagueLayout({ children, params }: Props) {
  const { id } = await params;
  const hint = await hintForDirectOpen(() => getChampionsleagueHint(id));

  return (
    <CityleagueHubHintProvider href={`/cityleague_results/championsleagues/${id}`} hint={hint}>
      {children}
    </CityleagueHubHintProvider>
  );
}
