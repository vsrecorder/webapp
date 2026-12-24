"use client";

import {
  PackedCityleagueDates,
  rememberCityleagueDateLink,
} from "@app/utils/cityleagueDateSkeletonHint";
import { CityleagueHubHint, rememberCityleagueHub } from "@app/utils/cityleagueHubSkeletonHint";

type Props = {
  // 開催日ページへのリンクがあるとき、その日のこと(packCityleagueDates)
  dates?: PackedCityleagueDates;
  // 開催月・シーズン・環境・大型大会のページへのリンクがあるとき、リンク先ごとに分かっていること
  hubs?: Record<string, CityleagueHubHint>;
  className?: string;
  children: React.ReactNode;
};

/*
 * 大会をまとめたページ(開催日・開催月・シーズン・環境・大型大会)へのリンクを包み、押された先の
 * ことを覚えておく。リンク先の骨格を、そのページの形に合わせるため。
 *
 * 開催日の索引には 800 日ほど並ぶので、リンクごとにクライアント部品にはせず、外側の1つで拾う
 * (CityleagueEventLinkMemory と同じ)。中のリンクはサーバコンポーネントのまま。
 */
export default function CityleagueHubLinkMemory({ dates, hubs, className, children }: Props) {
  return (
    <div
      className={className}
      // 遷移が始まる前に覚えたいので、リンク自身より先に受け取る
      onClickCapture={(e) => {
        const href = (e.target as Element).closest("a")?.getAttribute("href");
        if (!href) return;

        if (dates) rememberCityleagueDateLink(href, dates);
        const hint = hubs?.[href];
        if (hint) rememberCityleagueHub(href, hint);
      }}
    >
      {children}
    </div>
  );
}
