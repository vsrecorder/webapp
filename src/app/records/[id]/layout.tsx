import { cookies, headers } from "next/headers";

import { auth } from "@app/auth";

import RecordSkeletonHintProvider from "@app/components/organisms/Record/Skeleton/RecordSkeletonHintProvider";
import { getRecordSkeletonHint } from "@app/utils/recordSkeletonServer";

type Props = {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
};

/*
 * 骨格(loading.tsx)より外側で、骨格の手がかりを用意する。loading.tsx は page の取得を
 * 待たずに出るので、page で取っても骨格には間に合わない。
 *
 * 取るのは、ブラウザがページごと開くとき(URL から直接・再読み込み)だけ。アプリの中の移動で
 * 待つと、押してから骨格が出るまでが遅くなる。そちらは手前の画面で分かっている値を使う。
 * Sec-Fetch-Dest を送らない古いブラウザでは取らず、骨格は既定の形になる。
 */
export default async function RecordLayout({ children, params }: Props) {
  const isDocument = (await headers()).get("sec-fetch-dest") === "document";
  const { id } = await params;
  const session = isDocument ? await auth() : null;
  const cookieStore = session ? await cookies() : null;
  const hint =
    session && cookieStore
      ? await getRecordSkeletonHint(session.user.id, id, (name) => cookieStore.get(name)?.value)
      : undefined;

  return (
    <RecordSkeletonHintProvider recordId={id} hint={hint}>
      {children}
    </RecordSkeletonHintProvider>
  );
}
