import Link from "next/link";

import { LuChevronRight } from "react-icons/lu";

import GuideCta from "@app/components/organisms/Guide/GuideCta";
import { GuideLinkCard } from "@app/components/templates/Guide";

import { JsonLd, buildBreadcrumbJsonLd } from "@app/utils/breadcrumb";
import { GUIDE_INDEX, GUIDE_PAGES } from "@app/utils/guidePages";

// 使い方の一覧(/guide)。各ページへの入口と、サービスの短い説明を置く
export default function TemplateGuideIndex() {
  return (
    <div className="flex flex-col">
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "バトレコ", path: "/" },
          { name: GUIDE_INDEX.navLabel, path: GUIDE_INDEX.path },
        ])}
      />

      <div className="brand-gradient -mx-2 flex flex-col items-center gap-3 px-6 pb-10 pt-6 text-center text-white lg:gap-4 lg:pb-14 lg:pt-10">
        <nav aria-label="パンくず" className="text-xs text-white/75">
          <Link href="/" className="hover:text-white hover:underline">
            バトレコ
          </Link>
        </nav>
        <h1 className="text-2xl font-black leading-snug tracking-tight lg:text-4xl">
          {GUIDE_INDEX.h1}
        </h1>
        <p className="max-w-xl text-left text-sm leading-relaxed text-white/85 sm:text-center sm:text-balance lg:text-base">
          {GUIDE_INDEX.lead}
        </p>
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-2 pt-8 sm:px-4 lg:gap-14 lg:pt-12">
        <section className="flex flex-col gap-4">
          <h2 className="flex items-center gap-2.5 text-xl font-black leading-snug lg:text-2xl">
            <span aria-hidden className="brand-gradient h-6 w-1.5 shrink-0 rounded-full" />
            やりたいことから探す
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {GUIDE_PAGES.map((page) => (
              <li key={page.slug}>
                <GuideLinkCard page={page} />
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="flex items-center gap-2.5 text-xl font-black leading-snug lg:text-2xl">
            <span aria-hidden className="brand-gradient h-6 w-1.5 shrink-0 rounded-full" />
            {GUIDE_INDEX.aboutHeading}
          </h2>
          <div className="flex flex-col gap-3 text-sm leading-relaxed text-default-700 lg:text-base">
            {GUIDE_INDEX.about}
          </div>
          <ul className="flex flex-col gap-1.5 text-sm font-bold lg:text-base">
            {GUIDE_INDEX.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="group inline-flex items-center gap-1 text-primary hover:underline"
                >
                  {link.label}
                  <LuChevronRight className="shrink-0 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <GuideCta placement="guide_index" memberHref="/records/quick" memberLabel="対戦を記録する" />
      </div>
    </div>
  );
}
