"use client";

import { createContext, useContext, useEffect } from "react";

import {
  RecordSkeletonHint,
  recordHasDeckHint,
  recordMatchCountHint,
  rememberRecordIfUnknown,
} from "@app/utils/recordSkeletonHint";

// サーバが取った手がかり(URL から直接開いた・再読み込みしたときだけ入る)
const ServerHintContext = createContext<RecordSkeletonHint | undefined>(undefined);

type Props = {
  recordId: string;
  hint: RecordSkeletonHint | undefined;
  children: React.ReactNode;
};

/*
 * サーバが取った骨格の手がかりを、記録詳細の骨格へ渡す。
 *
 * サーバの描画とハイドレーションで同じ骨格になるよう、最初は context で渡す。そのうえで
 * タブの記憶(recordSkeletonHint)にも写し、あとから描く骨格(対戦の行など)にも使わせる。
 */
export default function RecordSkeletonHintProvider({ recordId, hint, children }: Props) {
  useEffect(() => {
    if (hint) rememberRecordIfUnknown(recordId, hint);
  }, [recordId, hint]);

  return <ServerHintContext.Provider value={hint}>{children}</ServerHintContext.Provider>;
}

/*
 * 記録詳細の骨格に渡す手がかり。このタブで覚えていることを優先する(開いたあとの変更も
 * 反映されているため)。どちらにも無ければ undefined(骨格は既定の形で描く)。
 */
export function useRecordSkeletonHint(recordId: string): RecordSkeletonHint {
  const serverHint = useContext(ServerHintContext);

  return {
    hasDeck: recordHasDeckHint(recordId) ?? serverHint?.hasDeck,
    matchCount: recordMatchCountHint(recordId) ?? serverHint?.matchCount,
  };
}
