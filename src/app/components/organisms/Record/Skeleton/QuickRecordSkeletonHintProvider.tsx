"use client";

import { createContext, useContext } from "react";

import { QuickRecordSkeletonHint } from "@app/utils/quickRecordSkeletonHint";
import { RecordCreateTab } from "@app/utils/recordCreatePrefs";

type Value = {
  // サーバ(records/quick/layout.tsx)が取った手がかり。取れなければ空
  hint: QuickRecordSkeletonHint;
  // 記録作成で最後に選んだタブ。記録のある人は記録作成へ送るので、その骨格に使う
  savedTab: RecordCreateTab | null;
};

const HintContext = createContext<Value>({ hint: {}, savedTab: null });

/*
 * サーバが取った手がかりを、クイック記録の骨格へ渡す。骨格を出す loading.tsx は props を
 * 受け取れないので、外側の layout から context で渡す。
 */
export default function QuickRecordSkeletonHintProvider({
  children,
  ...value
}: Value & { children: React.ReactNode }) {
  return <HintContext.Provider value={value}>{children}</HintContext.Provider>;
}

export function useQuickRecordSkeletonHint(): Value {
  return useContext(HintContext);
}
