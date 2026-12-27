import type { Metadata } from "next";

import { OG_SIZE, renderSiteOgImage } from "@app/utils/ogImage";
import { ogImageUrlFor } from "@app/utils/ogStorage";

/*
 * 固有の OGP 画像を持たない、文章だけの公開ページ(利用規約・プライバシーポリシー・
 * 本サービスにつきまして・クレジット)のメタ情報。
 *
 * 以前は title・description・canonical だけを書いていた。openGraph と twitter はルートの
 * レイアウトのものがそのまま引き継がれるので、共有したときの URL(og:url)・題名・説明が
 * トップページのものになっていた(canonical は /terms なのに og:url は / を指す)。
 * Next.js は openGraph を項目ごとには混ぜず丸ごと置き換えるので、ここで一式を組み立てる。
 * 画像はサイト共通の1枚(ルートのレイアウトと同じもの)を使う。
 */
export function staticPageMetadata({
  path,
  title,
  description,
}: {
  // そのページのパス(例: "/terms")。canonical と og:url に使う
  path: string;
  // 固有の題名。タブの題名にはルートの template が「 | バトレコ」を付ける
  title: string;
  description: string;
}): Metadata {
  const ogImageUrl = ogImageUrlFor("site", renderSiteOgImage);
  // openGraph・twitter の題名には template が効かないので、サイト名を自分で付ける
  const socialTitle = `${title} | バトレコ`;

  return {
    title,
    description,
    alternates: {
      canonical: path,
    },
    openGraph: {
      url: path,
      type: "website",
      title: socialTitle,
      description,
      siteName: "バトレコ",
      locale: "ja_JP",
      images: ogImageUrl ? [{ url: ogImageUrl, ...OG_SIZE, alt: socialTitle }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      site: "@vsrecorder_mobi",
      title: socialTitle,
      description,
      images: ogImageUrl ? [ogImageUrl] : undefined,
    },
  };
}
