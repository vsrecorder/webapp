import { auth } from "@app/auth";

import DeckSkeletonHintProvider from "@app/components/organisms/Deck/Skeleton/DeckSkeletonHintProvider";
import { getDeckSkeletonHint } from "@app/utils/deckDetailServer";
import { isValueMeterEnabled } from "@app/utils/featureFlags";

type Props = {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
};

/*
 * 骨格(loading.tsx)より外側で、骨格の手がかりを用意する。loading.tsx は page の取得を
 * 待たずに出るので、page で取っても骨格には間に合わない。
 *
 * アプリの中の入口(デッキモーダルの「詳細」・ホームの相棒デッキ)は next/link で、画面に
 * 出た時点で layout と骨格までが先読みされる。手がかりもそのとき一緒に届くので、押してから
 * 待たせずに実体の形の骨格を出せる。URL から直接開いたときは、page と同じ取得を共有する
 * (getDeckDetailInitialData)ので、上流への問い合わせは増えない。
 */
export default async function DeckLayout({ children, params }: Props) {
  const [session, { id }] = await Promise.all([auth(), params]);
  const hint = session
    ? await getDeckSkeletonHint(session.user.id, id, isValueMeterEnabled())
    : undefined;

  return <DeckSkeletonHintProvider hint={hint}>{children}</DeckSkeletonHintProvider>;
}
