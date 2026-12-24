"use client";

import { useParams, usePathname } from "next/navigation";

import { Card, CardBody, CardHeader, Skeleton } from "@heroui/react";

import PinnedBar from "@app/components/molecules/PinnedBar";
import { useChampionsleagueLeagueHint } from "@app/components/organisms/Championsleague/ChampionsleagueLeagueHintProvider";
import { CHAMPIONSLEAGUE_RESULT_BAR_CLASS } from "@app/components/organisms/Championsleague/championsleagueResultBar";
import { championsleagueSummarySkeletonLines } from "@app/components/organisms/Championsleague/championsleagueSummarySkeleton";
import ChampionsleagueLeagueSkeleton from "@app/components/organisms/Championsleague/Skeleton/ChampionsleagueLeagueSkeleton";

import CityleagueResultCardSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultCardSkeleton";

import { isDeckArchetypeChampionsleague } from "@app/utils/deckArchetype";

// 順位セクション（優勝／準優勝／ベスト4／ベスト8）の人数。
// 実体(ChampionsleagueResultByLeague)の順位セクションと同じ並びにする。
const RANK_SECTION_CARD_COUNTS = [1, 1, 2, 4];

// /cityleague_results/championsleagues/[id]/[league] の Suspense 境界。
//
// このアプリはルートレイアウト(TemplateLayout)が auth() を呼ぶため全ルートが動的で、
// 動的ルートは loading.tsx が無いと <Link> のプリフェッチ対象から外れる。
// つまりこのファイルが無いと、区分一覧からタップしてもサーバの描画が終わるまで
// 画面が前のページのまま固まる。
//
// loading.tsx は props を受け取らないので、大会の ID と区分はクライアント側で URL から読む(useParams)。
//
// 区分のこと(会場・要約文・大会の数・入賞の人数)は、押した画面か layout.tsx(URL から直接開いたとき)から
// 届く(useChampionsleagueLeagueHint)。届いていれば実体と同じ部品で組み、無ければ下の棒の形で出す。
export default function Loading() {
  const { id, league } = useParams<{ id: string; league: string }>();
  // 2027 シーズン以降の大会(ID に年が入っている)だけ、入賞カードにデッキの種類の行を取る。
  // 旧シーズン(『30th CELEBRATION』環境より前)の大会には種類が無く、取ると骨格にだけ出る
  const withDeckArchetype = isDeckArchetypeChampionsleague(id);
  const summaryLines = championsleagueSummarySkeletonLines(id, league);
  const view = useChampionsleagueLeagueHint(usePathname());

  if (view) {
    return (
      <ChampionsleagueLeagueSkeleton
        schedulePath={`/cityleague_results/championsleagues/${id}`}
        view={view}
        withDeckArchetype={withDeckArchetype}
      />
    );
  }

  return (
    // 上の余白(旧 pt-1)は実体と同じく先頭の固定バーの中身が持つ
    <div className="flex flex-col gap-3 pb-3">
      {/* 一覧への戻り導線（実体と同じ固定バー・同じクラス） */}
      <PinnedBar className={CHAMPIONSLEAGUE_RESULT_BAR_CLASS}>
        {/* 実体の戻るリンク(BackLink、ピル型)と同じ高さ(文字の行 20px + 上下の余白 12px) */}
        <Skeleton className="h-8 w-32 rounded-full" />
      </PinnedBar>

      {/* 大会名＋リーグ区分のヘッダー */}
      <Card className="w-full">
        <CardHeader className="flex-col items-start gap-2 bg-linear-to-br from-indigo-500/10 to-pink-500/10 px-3 py-3">
          {/* 実体と同じ並び: 「CHAMPIONS LEAGUE」 → h1(大会名 → リーグ区分) → 会期。
              以前は先頭の「CHAMPIONS LEAGUE」の行が無く、見出しが 16px 低かった */}
          <div className="flex min-w-0 flex-col gap-0.5">
            <Skeleton className="h-4 w-28 rounded-md" />
            <div className="flex flex-col gap-0.5">
              <Skeleton className="h-4 w-32 rounded-md" />
              <div className="pt-0.5">
                <Skeleton className="h-[1.375rem] w-40 rounded-md" />
              </div>
            </div>
            <Skeleton className="h-4 w-48 rounded-md" />
          </div>

          {/* 会場のチップ */}
          <div className="flex flex-wrap items-start gap-1">
            <Skeleton className="h-6 w-28 rounded-md" />
          </div>
        </CardHeader>

        <CardBody className="gap-2 px-3 py-2.5">
          {/* 入賞人数・デッキコード件数 */}
          <div className="flex items-center gap-4">
            <Skeleton className="h-4 w-20 rounded-md" />
            <Skeleton className="h-4 w-28 rounded-md" />
          </div>

          {/* 冒頭の要約文。実体は text-tiny / leading-relaxed(1行 19.5px)。390px 幅の実測は多くが
              4〜5行で、1日目大会と2日目大会に分かれた区分は6行。
              1本 12px + 間隔 8px で、上下の 3px と合わせて実体の高さとほぼ揃う(5行 98px、6行 118px) */}
          <div className="flex flex-col gap-2 py-[3px]">
            {Array.from({ length: summaryLines }).map((_, lineIndex) => (
              <Skeleton
                key={lineIndex}
                className={`h-3 rounded-md ${lineIndex === summaryLines - 1 ? "w-4/5" : "w-full"}`}
              />
            ))}
          </div>
        </CardBody>
      </Card>

      {/* イベントの見出しカードと順位ごとの節。実体(ChampionsleagueResultByLeague)と同じく
          <section className="flex flex-col gap-2 pt-2"> の中に並べる。
          以前は外側の gap-3 で並べていたため節の間隔が 12px(実体は 8px)で、見出し行の
          高さの差(16px / 実体 20px)とたまたま打ち消し合っていた */}
      <div className="flex flex-col gap-2 pt-2">
        {/* イベントの見出しカード（区分名・開催日・公式サイトへの導線） */}
        <Card shadow="sm" className="w-full">
          <CardBody className="gap-1 px-3 py-2.5">
            <Skeleton className="h-5 w-40 rounded-md" />
            <Skeleton className="h-4 w-52 rounded-md" />
            <Skeleton className="h-4 w-48 rounded-md" />
          </CardBody>
        </Card>

        {/* 順位ごとのセクション */}
        {RANK_SECTION_CARD_COUNTS.map((cardCount, sectionIndex) => (
          <section key={sectionIndex} className="flex flex-col gap-2">
            {/* 実体の見出しは text-small(行の高さ 20px) */}
            <div className="flex h-5 items-center gap-2 px-0.5">
              <span className="h-4 w-1 shrink-0 rounded-full bg-default-200" />
              <Skeleton className="h-4 w-20 rounded-md" />
              <Skeleton className="h-3 w-8 rounded-md" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: cardCount }).map((_, cardIndex) => (
                <CityleagueResultCardSkeleton
                  key={cardIndex}
                  showRankLabel={false}
                  withDeckArchetype={withDeckArchetype}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
