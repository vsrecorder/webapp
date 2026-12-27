"use client";

import { usePathname } from "next/navigation";

import { Card, CardBody, CardHeader, Skeleton } from "@heroui/react";

import { LuChevronRight } from "react-icons/lu";

import TextSkeleton from "@app/components/atoms/TextSkeleton";
import CityleagueHubHeaderSkeleton, {
  SubtitleBar,
} from "@app/components/organisms/Cityleague/Skeleton/CityleagueHubHeaderSkeleton";
import { useCityleagueHubHint } from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";

// /cityleague_results/championsleagues/[id] の Suspense 境界。
//
// このアプリはルートレイアウト(TemplateLayout)が auth() を呼ぶため全ルートが動的で、
// 動的ルートは loading.tsx が無いと <Link> のプリフェッチ対象から外れる。
// つまりこのファイルが無いと、大会一覧からタップしてもサーバの描画が終わるまで
// 画面が前のページのまま固まる。
//
// 中身は実体(page.tsx)と同じ「見出し → 概要カード → リーグ区分の一覧」。
// 以前は汎用の索引の骨格を使っていて概要カードが無く、区分の行も低かったため、
// 切り替わった瞬間に一覧が 243px 下へずれていた(390px 幅の実測)。
//
// 題・会期・区分ごとの大会の数・要約文は、押した画面か layout.tsx(URL から直接開いたとき)から届く
// (useCityleagueHubHint)。
// 要約文が分からないときは、代表的な長さの文を見えない形で敷いて行数を決める。
//
// 置き場所が (index) グループなのは、この骨格を索引ページだけに効かせるため。
// 直下に置くと詳細ページ(子セグメント)にも継承され、詳細側が自前の loading.tsx を
// 持っていても打ち消せない(子のツリーが組み上がるまで外側のこの境界が使われるため、
// 索引の骨格が先に出てから詳細の骨格に差し替わる)。

// 区分ごとの大会の数が分からないとき。多くの大会でマスター・シニア・ジュニアの3件
const DEFAULT_LEAGUE_DAYS = [1, 1, 1];

// 要約文が分からないときの、優勝者とデッキの名前のぶん。過去の26大会の実際の要約文と、幅 320〜412px で行数が
// いちばん多く合う長さにしてある(2026-12-24)
const WINNER_SIZER = "マスターリーグの優勝は〇〇〇〇選手（〇〇〇〇〇〇〇〇〇）。";

// 大会名の分からないときに、題と要約文の長さを決める名前。PJCS は名前が長く、題が2行になる
function titleSizer(pathname: string | null): string {
  const year = /\/pjcs(\d{4})$/.exec(pathname ?? "")?.[1];
  return year ? `ポケモンジャパンチャンピオンシップス${year}` : "チャンピオンズリーグ0000 〇〇";
}

export default function Loading() {
  const pathname = usePathname();
  const {
    title,
    subtitle,
    count,
    leagueDays = DEFAULT_LEAGUE_DAYS,
    description,
  } = useCityleagueHubHint(pathname);

  const sizerTitle = title ?? titleSizer(pathname);
  const descriptionSizer =
    description ??
    `${subtitle ?? "0000年0月0日 〜 0000年0月0日"}に開催された${sizerTitle}の結果です。` +
    WINNER_SIZER +
    `${leagueDays.length > 3 ? "マスター・シニア・ジュニア・オープン" : "マスター・シニア・ジュニア"}の各リーグについて、` +
    "優勝からベスト16までの入賞者のデッキコードとカードリストをリーグ区分ごとに掲載しています。";

  return (
    // data-nosnippet: 寸法合わせの伏せ字(「優勝は〇〇〇〇選手…」)を、検索結果の説明文に拾わせない
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8" data-nosnippet>
      <CityleagueHubHeaderSkeleton
        backHref="/cityleague_results/championsleagues"
        backLabel="大型大会の結果一覧"
        eyebrow="CHAMPIONS LEAGUE"
        titleLines={[title ?? <TextSkeleton key="title">{sizerTitle}</TextSkeleton>]}
        subtitle={subtitle ?? <SubtitleBar />}
        count={count}
        countLabel="結果が登録されたリーグ区分"
      />

      {/* 概要カード(会場のチップ・要約文・入賞人数) */}
      <Card className="w-full">
        <CardHeader className="flex-col items-start gap-2 px-3 py-3">
          <Skeleton className="h-6 w-44 rounded-md" />
        </CardHeader>
        <CardBody className="gap-2 px-3 pt-0 pb-3">
          <p className="text-tiny leading-relaxed text-default-500">
            <TextSkeleton>{descriptionSizer}</TextSkeleton>
          </p>
          <div className="flex h-4 items-center">
            <Skeleton className="h-3 w-16 rounded-md" />
          </div>
        </CardBody>
      </Card>

      {/* リーグ区分の一覧(区分名 → 大会ごとに、開催日・入賞数 → 優勝デッキ) */}
      <ul className="flex flex-col divide-y divide-default-100 overflow-hidden rounded-2xl border border-default-100 bg-content1">
        {leagueDays.map((dayCount, index) => (
          <li key={index} className="flex items-center justify-between gap-2 px-3 py-3">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex h-5 items-center">
                <Skeleton className="h-4 w-28 rounded-md" />
              </span>
              <span className="flex min-w-0 flex-col gap-1.5">
                {Array.from({ length: dayCount }, (_, dayIndex) => (
                  <span key={dayIndex} className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex h-4 items-center">
                      <Skeleton className="h-3 w-36 rounded-md" />
                    </span>
                    <span className="flex h-4 items-center">
                      <Skeleton className="h-3 w-56 rounded-md" />
                    </span>
                  </span>
                ))}
              </span>
            </span>
            <LuChevronRight className="shrink-0 text-default-300" />
          </li>
        ))}
      </ul>
    </div>
  );
}
