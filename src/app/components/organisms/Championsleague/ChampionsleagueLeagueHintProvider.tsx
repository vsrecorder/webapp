"use client";

import { createContext, useContext, useEffect } from "react";

import {
  ChampionsleagueLeagueView,
  championsleagueLeagueSkeletonHint,
  rememberChampionsleagueLeague,
} from "@app/utils/championsleagueLeagueSkeletonHint";

// サーバが取った手がかり(URL から直接開いた・再読み込みしたときだけ入る)
const ServerHintContext = createContext<ChampionsleagueLeagueView | undefined>(undefined);

type ProviderProps = {
  // 区分ページのパス
  href: string;
  hint: ChampionsleagueLeagueView | undefined;
  children: React.ReactNode;
};

/*
 * サーバが取った手がかりを、区分ページの骨格へ渡す。サーバの描画とハイドレーションで同じ骨格に
 * なるよう、最初は context で渡す。画面の記憶にも写し、戻ってきたときの骨格にも使わせる。
 */
export function ChampionsleagueLeagueHintProvider({ href, hint, children }: ProviderProps) {
  useEffect(() => {
    if (hint) rememberChampionsleagueLeague(href, hint);
  }, [href, hint]);

  return <ServerHintContext.Provider value={hint}>{children}</ServerHintContext.Provider>;
}

// どちらにも無ければ undefined(骨格は、何も分からない形で描く)
export function useChampionsleagueLeagueHint(
  href: string | null,
): ChampionsleagueLeagueView | undefined {
  const serverHint = useContext(ServerHintContext);

  return championsleagueLeagueSkeletonHint(href) ?? serverHint;
}

type LoaderProps = {
  // 区分ページのパス → そのページのこと
  views: Record<string, ChampionsleagueLeagueView>;
};

// リンク先の区分ページのことを、届いた時点で覚える(画面には何も出さない)
export function ChampionsleagueLeagueHintLoader({ views }: LoaderProps) {
  useEffect(() => {
    for (const [href, view] of Object.entries(views)) rememberChampionsleagueLeague(href, view);
  }, [views]);

  return null;
}
