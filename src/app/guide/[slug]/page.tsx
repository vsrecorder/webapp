import type { Metadata } from "next";
import { notFound } from "next/navigation";

import TemplateGuide from "@app/components/templates/Guide";

import { findGuidePage, guidePath } from "@app/utils/guidePages";
import { staticPageMetadata } from "@app/utils/staticPageMeta";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = findGuidePage(slug);

  // 本文が 404 になる URL では、題名や説明を作らない
  if (!page) return { title: "使い方" };

  return staticPageMetadata({
    path: guidePath(page.slug),
    title: page.title,
    description: page.description,
  });
}

/*
 * 使い方のページ。未ログインでも読める。文面は utils/guidePages.tsx。
 *
 * このルートには loading.tsx を置かない。置くと、存在しない URL の notFound() が 200 で返る
 * (骨格を先に送った時点でステータスが決まるため)。データの取得が無いので骨格も要らない。
 */
export default async function Page({ params }: Props) {
  const { slug } = await params;
  const page = findGuidePage(slug);

  if (!page) notFound();

  return <TemplateGuide page={page} />;
}
