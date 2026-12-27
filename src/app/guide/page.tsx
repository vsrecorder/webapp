import type { Metadata } from "next";

import TemplateGuideIndex from "@app/components/templates/GuideIndex";

import { GUIDE_INDEX } from "@app/utils/guidePages";
import { staticPageMetadata } from "@app/utils/staticPageMeta";

export function generateMetadata(): Metadata {
  return staticPageMetadata({
    path: GUIDE_INDEX.path,
    title: GUIDE_INDEX.title,
    description: GUIDE_INDEX.description,
  });
}

// 使い方の一覧。未ログインでも読める
export default function Page() {
  return <TemplateGuideIndex />;
}
