"use client";

import { createContext, useContext, useEffect } from "react";

import {
  CityleagueDateHint,
  cityleagueDateSkeletonHint,
  rememberCityleagueDate,
} from "@app/utils/cityleagueDateSkeletonHint";
import {
  CityleagueResultSkeletonHint,
  cityleagueResultSkeletonHint,
  rememberCityleagueResultHint,
} from "@app/utils/cityleagueResultSkeletonHint";
import {
  CityleagueHubHint,
  cityleagueHubSkeletonHint,
  rememberCityleagueHub,
} from "@app/utils/cityleagueHubSkeletonHint";

/*
 * サーバが取った骨格の手がかり(URL から直接開いた・再読み込みしたときだけ入る)を、骨格へ渡す。
 *
 * サーバの描画とハイドレーションで同じ骨格になるよう、最初は context で渡す。そのうえで画面の記憶にも
 * 写し、ほかのページへ進んでから戻ってきたときの骨格にも使わせる。
 */
const DateHintContext = createContext<CityleagueDateHint | undefined>(undefined);
const HubHintContext = createContext<CityleagueHubHint | undefined>(undefined);
const ResultHintContext = createContext<CityleagueResultSkeletonHint | undefined>(undefined);

type DateProps = {
  dateParam: string;
  hint: CityleagueDateHint | undefined;
  children: React.ReactNode;
};

export function CityleagueDateHintProvider({ dateParam, hint, children }: DateProps) {
  useEffect(() => {
    if (hint) rememberCityleagueDate(dateParam, hint);
  }, [dateParam, hint]);

  return <DateHintContext.Provider value={hint}>{children}</DateHintContext.Provider>;
}

type HubProps = {
  // 開催月・シーズン・環境・大型大会のページのパス
  href: string;
  hint: CityleagueHubHint | undefined;
  children: React.ReactNode;
};

export function CityleagueHubHintProvider({ href, hint, children }: HubProps) {
  useEffect(() => {
    if (hint) rememberCityleagueHub(href, hint);
  }, [href, hint]);

  return <HubHintContext.Provider value={hint}>{children}</HubHintContext.Provider>;
}

type ResultProps = {
  officialEventId: number;
  hint: CityleagueResultSkeletonHint | undefined;
  children: React.ReactNode;
};

export function CityleagueResultHintProvider({ officialEventId, hint, children }: ResultProps) {
  useEffect(() => {
    if (hint) rememberCityleagueResultHint(officialEventId, hint);
  }, [officialEventId, hint]);

  return <ResultHintContext.Provider value={hint}>{children}</ResultHintContext.Provider>;
}

// 画面で覚えていることを優先する。どちらにも無ければ、骨格は既定の形で描く
export function useCityleagueDateHint(dateParam: string): CityleagueDateHint | undefined {
  const serverHint = useContext(DateHintContext);

  return cityleagueDateSkeletonHint(dateParam) ?? serverHint;
}

export function useCityleagueHubHint(href: string | null): CityleagueHubHint {
  const serverHint = useContext(HubHintContext);

  return { ...serverHint, ...cityleagueHubSkeletonHint(href) };
}

// 個別ページ。サーバが取ったものは入賞の全員が入っているので、そちらを優先する
export function useCityleagueResultHint(officialEventId: number): CityleagueResultSkeletonHint {
  const serverHint = useContext(ResultHintContext);

  return { ...cityleagueResultSkeletonHint(officialEventId), ...serverHint };
}
