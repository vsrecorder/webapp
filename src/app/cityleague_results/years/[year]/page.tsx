import type { Metadata } from "next";
import { notFound } from "next/navigation";

import TemplateCityleagueYearReview from "@app/components/templates/CityleagueYearReview";

import { buildBreadcrumbJsonLd, JsonLd } from "@app/utils/breadcrumb";
import { CITATION_PATH, citationUrl } from "@app/utils/citation";
import {
  cityleagueYearReviewHeading,
  cityleagueYearReviewLead,
  cityleagueYearReviewPath,
  cityleagueYearReviewTitle,
  parseYearParam,
} from "@app/utils/cityleagueYearReview";
import { getCityleagueYearReview } from "@app/utils/cityleagueYearReviewServer";
import { todayJSTDateString } from "@app/utils/date";
import { staticPageMetadata } from "@app/utils/staticPageMeta";

/*
 * 年ごとのシティリーグのまとめ(大会数・優勝デッキ)。ねらいと数字の出どころは utils/cityleagueYearReview。
 *
 * loading.tsx は置かない(置くと、無い年の URL が 404 ではなく 200 で返る)。
 */

type Props = {
  params: Promise<{
    year: string;
  }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const year = parseYearParam((await params).year, todayJSTDateString());
  if (!year) return { title: "シティリーグ結果" };

  const review = await getCityleagueYearReview(year);
  // 本文が 404 になる年(大会が 1 つも無い)では、題名や説明を作らない
  if (review.events.total === 0) return { title: "シティリーグ結果" };

  return {
    ...staticPageMetadata({
      path: cityleagueYearReviewPath(year),
      title: cityleagueYearReviewTitle(year),
      description: `${cityleagueYearReviewLead(year, review.events, review.deck?.overall ?? null).join("")}月ごと・都道府県ごとの大会数と、優勝デッキのランキングをまとめています。`,
    }),
  };
}

export default async function Page({ params }: Props) {
  const year = parseYearParam((await params).year, todayJSTDateString());
  if (!year) notFound();

  const review = await getCityleagueYearReview(year);
  if (review.events.total === 0) notFound();

  const heading = cityleagueYearReviewHeading(year);
  const path = cityleagueYearReviewPath(year);

  const breadcrumb = buildBreadcrumbJsonLd([
    { name: "バトレコ", path: "/" },
    { name: "シティリーグ結果", path: "/cityleague_results" },
    { name: heading, path },
  ]);

  // 数字の表として読めるページなので、データセットとしても示す(利用条件は「データの引用について」)
  const dataset = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: heading,
    description: cityleagueYearReviewLead(year, review.events, review.deck?.overall ?? null).join(
      "",
    ),
    url: citationUrl(path),
    temporalCoverage: `${review.events.firstDate}/${review.events.lastDate}`,
    spatialCoverage: "日本",
    isAccessibleForFree: true,
    license: citationUrl(CITATION_PATH),
    creator: { "@type": "Organization", name: "バトレコ", url: citationUrl("") },
  };

  return (
    <>
      <JsonLd data={breadcrumb} />
      <JsonLd data={dataset} />
      <TemplateCityleagueYearReview review={review} />
    </>
  );
}
