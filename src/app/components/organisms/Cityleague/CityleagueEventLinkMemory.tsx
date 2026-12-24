"use client";

import {
  PackedCityleagueDates,
  rememberCityleagueDateLink,
} from "@app/utils/cityleagueDateSkeletonHint";
import {
  findPackedCityleagueEvent,
  PackedCityleagueEvents,
  rememberCityleagueEvent,
} from "@app/utils/cityleagueResultSkeletonHint";

type Props = {
  // リンク先の大会(packCityleagueEvents)
  events: PackedCityleagueEvents;
  // 開催日ページへのリンクがあるとき、その日のこと(getCityleagueDateHints)
  dates?: PackedCityleagueDates;
  className?: string;
  children: React.ReactNode;
};

/*
 * 個別ページへのリンクの一覧を包み、押された大会の店舗名やリーグを覚えておく。
 * 個別ページの骨格を、その大会の形に合わせるため(utils/cityleagueResultSkeletonHint)。
 * 開催日ページへのリンク(「この日の結果をまとめて見る」)では、その日のリーグごとの大会数などを覚える
 * (utils/cityleagueDateSkeletonHint)。
 *
 * 1ページに最大700件ほど並ぶので、リンクごとにクライアント部品にはせず、外側の1つで拾う。
 * 中のリンクはサーバコンポーネントのまま。
 */
export default function CityleagueEventLinkMemory({
  events,
  dates,
  className,
  children,
}: Props) {
  return (
    <div
      className={className}
      // 遷移が始まる前に覚えたいので、リンク自身より先に受け取る
      onClickCapture={(e) => {
        const href = (e.target as Element).closest("a")?.getAttribute("href") ?? "";
        const id = Number(/^\/cityleague_results\/(\d+)$/.exec(href)?.[1]);
        const event = id ? findPackedCityleagueEvent(events, id) : undefined;
        if (event) rememberCityleagueEvent(id, event);

        if (dates) rememberCityleagueDateLink(href, dates);
      }}
    >
      {children}
    </div>
  );
}
