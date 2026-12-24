"use client";

import { useEffect } from "react";

import { CityleagueHubHint, rememberCityleagueHub } from "@app/utils/cityleagueHubSkeletonHint";

type Props = {
  hubs: Record<string, CityleagueHubHint>;
};

/*
 * リンク先の骨格の手がかりを、届いた時点で覚える(画面には何も出さない)。
 * 一覧より後から届くものに使う。一覧と一緒に決まるものは CityleagueHubLinkMemory で足りる。
 */
export default function CityleagueHubHintLoader({ hubs }: Props) {
  useEffect(() => {
    for (const [href, hint] of Object.entries(hubs)) rememberCityleagueHub(href, hint);
  }, [hubs]);

  return null;
}
