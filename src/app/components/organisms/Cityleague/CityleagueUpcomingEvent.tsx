import Link from "next/link";

import { Card, CardBody, CardHeader, Chip } from "@heroui/react";

import { LuCalendarClock, LuChartPie, LuExternalLink, LuTrophy } from "react-icons/lu";

import BackLink from "@app/components/molecules/BackLink";
import PinnedBar from "@app/components/molecules/PinnedBar";
import CityleagueInfoChip from "@app/components/organisms/Cityleague/CityleagueInfoChip";
import CityleagueLogo from "@app/components/organisms/Cityleague/CityleagueLogo";
import CityleagueUpcomingRecordCard from "@app/components/organisms/Cityleague/CityleagueUpcomingRecordCard";

import {
  CITYLEAGUE_UPCOMING_PATH,
  CITYLEAGUE_UPCOMING_STATUS_LABEL,
  CityleagueUpcomingInfo,
  cityleagueUpcomingFacts,
  cityleagueUpcomingSummary,
} from "@app/utils/cityleagueUpcoming";
import { VSLAB_PUBLIC_ORIGIN } from "@app/utils/similarDecks";

type Props = {
  upcoming: CityleagueUpcomingInfo;
  // 同じ日のほかの会場などへのリンク。サーバコンポーネントのまま受け取るため props で差し込む
  relatedSection?: React.ReactNode;
  // 骨格(読み込み中)として出す。中身は実体と同じで、押せなくして、見出しを見出し要素にしない
  skeleton?: boolean;
};

const LINK_CLASS =
  "flex items-center gap-1 rounded-full border border-default-200 bg-content1 px-2.5 py-1 font-bold text-tiny text-default-600 hover:bg-default-100";

/*
 * 結果がまだ載っていないシティリーグ(開催前・当日・開催直後)の個別ページ。
 *
 * 結果のページ(CityleagueResultByOfficialEventId)と同じ URL で、結果が載るまでのあいだ出す。
 * 先頭のバーと情報カードの見出しは結果のページと同じ並びにして、結果が載ったときに
 * 「同じ大会のページ」のまま中身が増えたと分かるようにする。
 *
 * 中身は大会の情報だけで決まり、取得を待つものが無い。骨格(CityleagueResultDetailSkeleton)も
 * この部品をそのまま出すので、実体に差し替わるときにずれない。
 */
export default function CityleagueUpcomingEvent({
  upcoming,
  relatedSection,
  skeleton = false,
}: Props) {
  // 見出しは骨格と実体で二重にならないよう、骨格では見出し要素にしない
  const Heading = skeleton ? "div" : "h1";
  const SectionHeading = skeleton ? "div" : "h2";

  return (
    // 上の余白は、結果のページと同じく先頭の固定バーの中身が持つ
    <div className="flex flex-col gap-3 pb-3" inert={skeleton}>
      <PinnedBar className="flex items-center justify-between gap-2 pt-3">
        <BackLink href="/cityleague_results" label="シティリーグ結果一覧" />
      </PinnedBar>

      <Card className="w-full">
        <CardHeader className="flex-col items-start gap-2 bg-linear-to-br from-indigo-500/10 to-pink-500/10 px-3 py-3">
          <div className="flex w-full items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              {/* 結果のページと同じ: 大会名＋店舗名＋開催日(行どうしが繋がらないよう空白を挟む) */}
              <Heading className="flex flex-col gap-0.5">
                <span className="font-bold text-tiny text-default-400">{upcoming.title}</span>{" "}
                <span className="pt-0.5 font-bold text-medium leading-snug">
                  {upcoming.shop_name}
                </span>{" "}
                <span className="font-bold text-tiny text-default-500">{upcoming.dateText}</span>
              </Heading>
            </div>

            <span className="shrink-0">
              <CityleagueLogo alt="シティリーグ" />
            </span>
          </div>

          <div className="flex flex-wrap items-start gap-1">
            <Chip size="sm" radius="md" color="primary" variant="flat">
              <small className="font-bold">
                {CITYLEAGUE_UPCOMING_STATUS_LABEL[upcoming.status]}
              </small>
            </Chip>
            <CityleagueInfoChip>{`${upcoming.league_title}リーグ`}</CityleagueInfoChip>
            <CityleagueInfoChip>{upcoming.prefecture_name}</CityleagueInfoChip>
            {/* 先の大会は対戦環境がまだ決まっていない(名前が空)。空のチップは出さない */}
            {upcoming.environment_title && (
              <CityleagueInfoChip>{`『${upcoming.environment_title}』`}</CityleagueInfoChip>
            )}
          </div>
        </CardHeader>

        <CardBody className="gap-2 px-3 py-2.5">
          <p className="text-tiny leading-relaxed text-default-500">
            {cityleagueUpcomingSummary(upcoming)}
          </p>

          <dl className="flex flex-col gap-0.5 rounded-lg bg-default-100 px-3 py-2 text-tiny">
            {cityleagueUpcomingFacts(upcoming).map(({ label, value }) => (
              <div key={label} className="flex gap-1.5">
                <dt className="w-24 shrink-0 font-bold text-default-600">{label}</dt>
                <dd className="min-w-0 break-words text-default-500">{value}</dd>
              </div>
            ))}
          </dl>

          <p className="text-tiny leading-relaxed text-default-400">
            開催情報は、公式サイト（プレイヤーズクラブ）の発表をもとにしています。変更や中止、参加の申し込みは、公式サイトで確認してください。
          </p>
        </CardBody>
      </Card>

      <CityleagueUpcomingRecordCard upcoming={upcoming} />

      {/* 結果が載るまでのあいだの行き先。どの大会でも同じ */}
      <section className="flex flex-col gap-2 pt-3">
        <SectionHeading className="px-0.5 font-bold text-small text-default-700">
          結果が載るまでに
        </SectionHeading>

        {/* 縦に1つずつ並べる(結果のページの「まとめて結果を見る」と同じ。右下のボタンに重ねない) */}
        <nav className="flex flex-col items-start gap-2">
          <Link href="/cityleague_results" className={LINK_CLASS}>
            <LuTrophy className="h-3 w-3 shrink-0 text-primary" />
            <span>最近のシティリーグ結果</span>
          </Link>
          <Link href={CITYLEAGUE_UPCOMING_PATH} className={LINK_CLASS}>
            <LuCalendarClock className="h-3 w-3 shrink-0 text-primary" />
            <span>開催予定のシティリーグ</span>
          </Link>
          <Link href="/deck_meta" className={LINK_CLASS}>
            <LuChartPie className="h-3 w-3 shrink-0 text-primary" />
            <span>いまのデッキ使用率（対戦環境分析）</span>
          </Link>
          {/* 姉妹サービス。別タブで開く(見ていた大会をこちらに残す)。同じ運営なのでリファラは渡す */}
          <a href={VSLAB_PUBLIC_ORIGIN} target="_blank" rel="noopener" className={LINK_CLASS}>
            <span>入賞デッキの傾向をバトラボで見る</span>
            <LuExternalLink className="h-3 w-3 shrink-0 text-default-400" />
          </a>
        </nav>
      </section>

      {relatedSection}
    </div>
  );
}
