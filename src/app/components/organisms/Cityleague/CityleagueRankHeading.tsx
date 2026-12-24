import TextSkeleton from "@app/components/atoms/TextSkeleton";

import { RankSection } from "@app/utils/cityleagueRank";

type Props = {
  section: RankSection<unknown>;
  // 骨格か。見出しは差し替わる前と後で二重にならないよう、骨格では見出し要素にしない
  skeleton?: boolean;
  // 人数がまだ分からないか(骨格だけ)。順位の名前と色はどの大会でも同じなので常に出す
  countUnknown?: boolean;
};

// シティリーグ個別ページの、順位ごとの節の見出し。実体と骨格で共有する
export default function CityleagueRankHeading({
  section,
  skeleton = false,
  countUnknown = false,
}: Props) {
  const Heading = skeleton ? "div" : "h2";
  const count = `${section.results.length}名`;

  return (
    <div className="flex items-center gap-2 px-0.5">
      <span className={`h-4 w-1 shrink-0 rounded-full ${section.accent}`} />
      <Heading className="font-bold text-small">{section.label}</Heading>
      <span className="text-tiny text-default-400">
        {countUnknown ? <TextSkeleton>{count}</TextSkeleton> : count}
      </span>
    </div>
  );
}
