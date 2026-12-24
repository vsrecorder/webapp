"use client";

import { createContext, use, useContext, useEffect } from "react";

import {
  RecordSkeletonHint,
  pendingRecordSkeletonHint,
  recordSkeletonHint,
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
 * 反映されているため)。どちらにも無い項目は入らない(骨格は既定の形で描く)。
 */
export function useRecordSkeletonHint(recordId: string): RecordSkeletonHint {
  const serverHint = useContext(ServerHintContext);

  return { ...serverHint, ...recordSkeletonHint(recordId) };
}

/*
 * 記録詳細のページの描き始め(loading.tsx の骨格と、記録が届くまで同じ骨格を出す RecordById)用。
 *
 * 押した時点で取りに行った手がかり(prefetchRecordSkeletonHint)がまだ届いていなければ、届くまで
 * 描画を止めて待つ。そのあいだは押す前の画面のまま。先に既定の形で出すと、実体に差し替わるときに
 * 下がずれる。
 *
 * ほかの場所では使わない。すでに出ている画面(記録情報モーダルなど)で待つと、その画面が
 * まるごと読み込み中に戻る。
 */
export function useAwaitedRecordSkeletonHint(recordId: string): RecordSkeletonHint {
  const pending = pendingRecordSkeletonHint(recordId);
  if (pending) use(pending);

  return useRecordSkeletonHint(recordId);
}
