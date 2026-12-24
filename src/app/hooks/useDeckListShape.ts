"use client";

import { useMemo, useSyncExternalStore } from "react";

import { DeckListShape, parseDeckListShape } from "@app/utils/deckListPrefs";
import { readDeckListShapeValue } from "@app/utils/deckListShape";

// 骨格を表示しているあいだには変わらないので、変化は受け取らない
const subscribeNoop = () => () => {};

/*
 * 前に開いたときの一覧の形(骨格用)。serverValue はサーバが cookie から読んだ値で、サーバ描画と
 * ハイドレーションに使う。アプリの中の移動では先読みした時点の値が古いことがあるので、
 * ブラウザの cookie を読み直す。
 */
export function useDeckListShape(serverValue?: string): DeckListShape {
  const value = useSyncExternalStore(
    subscribeNoop,
    readDeckListShapeValue,
    () => serverValue ?? "",
  );

  return useMemo(() => parseDeckListShape(value), [value]);
}
