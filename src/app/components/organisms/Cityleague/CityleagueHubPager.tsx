import Link from "next/link";

import { LuChevronRight } from "react-icons/lu";

import CityleagueHubLinkMemory from "@app/components/organisms/Cityleague/CityleagueHubLinkMemory";

import { PackedCityleagueDates } from "@app/utils/cityleagueDateSkeletonHint";
import { CityleagueHubHint } from "@app/utils/cityleagueHubSkeletonHint";

export type CityleagueHubPagerItem = {
  href: string;
  title: string;
  // 結果が登録された大会の数
  count?: number;
};

type Props = {
  // 何の前後か(「開催日」「月」「シーズン」「環境」)。「前の開催日」「次の開催日」のように出す
  axis: string;
  // 1つ前(古いほう)
  older?: CityleagueHubPagerItem;
  // 1つ次(新しいほう)
  newer?: CityleagueHubPagerItem;
  // 押した先の骨格へ引き継ぐ手がかり(CityleagueHubLinkMemory)
  dates?: PackedCityleagueDates;
  hubs?: Record<string, CityleagueHubHint>;
};

/*
 * 大会をまとめたページ(開催日・開催月・シーズン・環境)の末尾に置く、前後のページへのリンク。
 * 置く理由は utils/cityleagueAdjacent。
 *
 * 横に2つ並べると、幅 360px では「2026年12月20日(日)」が入りきらずに切れるので、
 * 索引(CityleagueIndexList)と同じ形の行を縦に並べる。リンクの文言に行き先の名前がそのまま入る。
 * サーバコンポーネントのままにして、リンクを HTML に載せる。
 */
export default function CityleagueHubPager({ axis, older, newer, dates, hubs }: Props) {
  const items = [
    older && { ...older, caption: `前の${axis}` },
    newer && { ...newer, caption: `次の${axis}` },
  ].filter((item) => !!item);

  if (items.length === 0) return null;

  return (
    <CityleagueHubLinkMemory dates={dates} hubs={hubs}>
      <nav
        aria-label={`前後の${axis}`}
        className="flex flex-col divide-y divide-default-100 overflow-hidden rounded-2xl border border-default-100 bg-content1"
      >
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-default-50"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-tiny text-default-400">{item.caption}</span>
              <span className="truncate font-bold text-small">{item.title}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {item.count !== undefined && (
                <span className="font-bold text-tiny text-default-500">{item.count}件</span>
              )}
              <LuChevronRight className="text-default-300" />
            </span>
          </Link>
        ))}
      </nav>
    </CityleagueHubLinkMemory>
  );
}
