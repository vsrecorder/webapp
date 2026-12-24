"use client";

import { useMemo } from "react";

import { useClientValue } from "@app/hooks/useClientValue";
import { RecordListShape, parseRecordListShape } from "@app/utils/recordListPrefs";
import { readRecordListShapeValue } from "@app/utils/recordListShape";

/*
 * 前に開いたときの記録一覧の形(骨格用)。serverValue はサーバが cookie から読んだ値。
 * アプリの中の移動では先読みした時点の値が古いことがあるので、ブラウザの cookie を読み直す
 * (useDeckListShape と同じ)。
 */
export function useRecordListShape(serverValue = ""): RecordListShape {
  const value = useClientValue(readRecordListShapeValue, serverValue);

  return useMemo(() => parseRecordListShape(value), [value]);
}
