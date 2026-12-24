import { cityleagueRankBadgeClass, cityleagueRankLabel } from "@app/utils/cityleagueRank";

// 順位の印(「🥇 優勝」など)。入賞カードとその骨格で使う。ラベルの無い順位では出さない
export default function CityleagueRankBadge({ rank }: { rank: number }) {
  const label = cityleagueRankLabel(rank, true);
  if (!label) return null;

  return (
    <div
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-bold shadow-sm ${cityleagueRankBadgeClass(rank)}`}
    >
      {label}
    </div>
  );
}
