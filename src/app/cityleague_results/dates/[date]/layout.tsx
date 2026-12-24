import { CityleagueDateHintProvider } from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";
import { getCityleagueDateHint, hintForDirectOpen } from "@app/utils/cityleagueSkeletonHintServer";

type Props = {
  children: React.ReactNode;
  params: Promise<{ date: string }>;
};

// 骨格(loading.tsx)より外側で、URL から直接開いたときの手がかりを用意する(hintForDirectOpen)
export default async function CityleagueDateLayout({ children, params }: Props) {
  const { date } = await params;
  const hint = await hintForDirectOpen(() => getCityleagueDateHint(date));

  return (
    <CityleagueDateHintProvider dateParam={date} hint={hint}>
      {children}
    </CityleagueDateHintProvider>
  );
}
