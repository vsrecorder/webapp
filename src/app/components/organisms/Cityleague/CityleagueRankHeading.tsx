import TextSkeleton from "@app/components/atoms/TextSkeleton";

import { RankSection } from "@app/utils/cityleagueRank";

type Props = {
  section: RankSection<unknown>;
  /*
   * 見出しに添えるデッキの呼び名(優勝の節だけ。utils/cityleagueResultDetail の rankHeadingDeckName)。
   * 空文字・未指定なら順位の名前だけの見出しになる
   */
  deckName?: string;
  // 骨格か。見出しは差し替わる前と後で二重にならないよう、骨格では見出し要素にしない
  skeleton?: boolean;
  // 人数がまだ分からないか(骨格だけ)。順位の名前と色はどの大会でも同じなので常に出す
  countUnknown?: boolean;
  // デッキの呼び名がまだ分からないか(骨格だけ)。deckName には代わりの文字が入っていて、棒にする
  deckNameUnknown?: boolean;
};

/*
 * シティリーグ個別ページの、順位ごとの節の見出し。実体と骨格で共有する。
 *
 * 優勝の節では、順位の名前の後ろにデッキの呼び名を続ける(「🥇 優勝 ドラパルトex(バシャーモ型)」)。
 * 呼び名は 1 行に収め、入りきらなければ末尾を省く(折り返すと節の高さが呼び名の長さで変わり、
 * 骨格と合わなくなる。全文は見出しの文字列としては残り、すぐ下の入賞カードにも出ている)。
 */
export default function CityleagueRankHeading({
  section,
  deckName = "",
  skeleton = false,
  countUnknown = false,
  deckNameUnknown = false,
}: Props) {
  const Heading = skeleton ? "div" : "h2";
  const count = `${section.results.length}名`;

  return (
    <div className="flex items-center gap-2 px-0.5">
      <span className={`h-4 w-1 shrink-0 rounded-full ${section.accent}`} />
      <Heading className="flex min-w-0 items-center gap-2 font-bold text-small">
        <span className="shrink-0">{section.label}</span>
        {deckName && (
          <>
            {/* 見出しの文字列として読んだとき順位とデッキ名が繋がらないよう空白を挟む(flex では描画されない) */}{" "}
            <span className="min-w-0 truncate text-default-600">
              {deckNameUnknown ? <TextSkeleton>{deckName}</TextSkeleton> : deckName}
            </span>
          </>
        )}
      </Heading>
      <span className="shrink-0 text-tiny text-default-400">
        {countUnknown ? <TextSkeleton>{count}</TextSkeleton> : count}
      </span>
    </div>
  );
}
