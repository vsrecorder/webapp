import { CityleagueHubHintProvider } from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";
import { getCityleagueMonthHint, hintForDirectOpen } from "@app/utils/cityleagueSkeletonHintServer";

type Props = {
  children: React.ReactNode;
  params: Promise<{ month: string }>;
};

// 骨格(loading.tsx)より外側で、URL から直接開いたときの手がかりを用意する(hintForDirectOpen)
export default async function CityleagueMonthLayout({ children, params }: Props) {
  const { month } = await params;
  const hint = await hintForDirectOpen(() => getCityleagueMonthHint(month));

  return (
    <CityleagueHubHintProvider href={`/cityleague_results/months/${month}`} hint={hint}>
      {children}
    </CityleagueHubHintProvider>
  );
}
