"use client";

import { createContext, useContext } from "react";

import { DeckSkeletonHint } from "@app/utils/deckSkeletonHint";

const NO_HINT: DeckSkeletonHint = {};
const HintContext = createContext<DeckSkeletonHint>(NO_HINT);

type Props = {
  // サーバ(decks/[id]/layout.tsx)が取った手がかり。取れなければ渡さない
  hint: DeckSkeletonHint | undefined;
  children: React.ReactNode;
};

/*
 * サーバが取った手がかりを、デッキ詳細の骨格へ渡す。骨格を出す loading.tsx は props を
 * 受け取れないので、外側の layout から context で渡す。
 */
export default function DeckSkeletonHintProvider({ hint, children }: Props) {
  return <HintContext.Provider value={hint ?? NO_HINT}>{children}</HintContext.Provider>;
}

export function useDeckSkeletonHint(): DeckSkeletonHint {
  return useContext(HintContext);
}
