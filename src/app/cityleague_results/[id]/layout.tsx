import { CityleagueResultHintProvider } from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";
import {
  DIRECT_OPEN_DECK_SUMMARY_WAIT_MS,
  getCityleagueResultHint,
} from "@app/utils/cityleagueResultServer";
import { hintForDirectOpen } from "@app/utils/cityleagueSkeletonHintServer";

type Props = {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
};

// 骨格(loading.tsx)より外側で、URL から直接開いたときの手がかりを用意する(hintForDirectOpen)
export default async function CityleagueResultLayout({ children, params }: Props) {
  const { id } = await params;
  const officialEventId = Number(id);
  const hint = await hintForDirectOpen(() =>
    getCityleagueResultHint(officialEventId, DIRECT_OPEN_DECK_SUMMARY_WAIT_MS),
  );

  return (
    <CityleagueResultHintProvider officialEventId={officialEventId} hint={hint}>
      {children}
    </CityleagueResultHintProvider>
  );
}
