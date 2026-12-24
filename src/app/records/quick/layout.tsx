import { cookies } from "next/headers";

import { auth } from "@app/auth";

import QuickRecordSkeletonHintProvider from "@app/components/organisms/Record/Skeleton/QuickRecordSkeletonHintProvider";
import { getQuickRecordSkeletonHint } from "@app/utils/quickRecordServer";
import {
  RECORD_CREATE_SELECTED_TAB_COOKIE,
  parseRecordCreateTab,
} from "@app/utils/recordCreatePrefs";

/*
 * 骨格(loading.tsx)より外側で、骨格の手がかりを用意する(デッキ詳細の layout と同じ型)。
 * page と同じ取得を共有するので、上流への問い合わせは増えない。
 */
export default async function QuickRecordLayout({ children }: { children: React.ReactNode }) {
  const [session, store] = await Promise.all([auth(), cookies()]);
  const hint = session ? await getQuickRecordSkeletonHint(session.user.id) : {};

  return (
    <QuickRecordSkeletonHintProvider
      hint={hint}
      savedTab={parseRecordCreateTab(store.get(RECORD_CREATE_SELECTED_TAB_COOKIE)?.value)}
    >
      {children}
    </QuickRecordSkeletonHintProvider>
  );
}
