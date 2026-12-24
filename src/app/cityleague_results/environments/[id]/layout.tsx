import { CityleagueHubHintProvider } from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";
import {
  getCityleagueEnvironmentHint,
  hintForDirectOpen,
} from "@app/utils/cityleagueSkeletonHintServer";

type Props = {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
};

// 骨格(loading.tsx)より外側で、URL から直接開いたときの手がかりを用意する(hintForDirectOpen)
export default async function CityleagueEnvironmentLayout({ children, params }: Props) {
  const { id } = await params;
  const hint = await hintForDirectOpen(() => getCityleagueEnvironmentHint(id));

  return (
    <CityleagueHubHintProvider href={`/cityleague_results/environments/${id}`} hint={hint}>
      {children}
    </CityleagueHubHintProvider>
  );
}
