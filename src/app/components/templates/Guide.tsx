import Link from "next/link";

import { LuChevronRight } from "react-icons/lu";

import GuideCta from "@app/components/organisms/Guide/GuideCta";
import PhoneMock from "@app/components/molecules/PhoneMock";

import { JsonLd, buildBreadcrumbJsonLd } from "@app/utils/breadcrumb";
import { GUIDE_INDEX, GuidePage, guidePath, otherGuidePages } from "@app/utils/guidePages";

type Props = {
  page: GuidePage;
};

/*
 * 使い方のページ(/guide/◯◯)。未ログインでも読める、文章が主役のページ。
 *
 * 「ポケカ 対戦記録」「ポケカ 勝率 管理」のように、サービスを探している検索の受け皿にする。
 * 検索から登録する人の 9 割はトップに着いていた(2026-09-28〜12-21 の流入元の記録で 102 人中 92 人)が、
 * サービスを紹介する公開ページはトップと /kizuna しか無く、用途ごとの問いに答えるページが無かった。
 *
 * 中身はすべてサーバで描く(データの取得は無い)。読み込み中の骨格も要らない。
 * 文面は utils/guidePages.tsx にまとめてある。機能を変えたら、そちらの文も直すこと。
 */
export default function TemplateGuide({ page }: Props) {
  const others = otherGuidePages(page.slug);

  return (
    <div className="flex flex-col">
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "バトレコ", path: "/" },
          { name: GUIDE_INDEX.navLabel, path: GUIDE_INDEX.path },
          { name: page.navLabel, path: guidePath(page.slug) },
        ])}
      />

      {/* 見出しの帯。規約類のページと同じく、ヘッダーの下から全幅で敷く */}
      <div className="brand-gradient -mx-2 flex flex-col items-center gap-3 px-6 pb-10 pt-6 text-center text-white lg:gap-4 lg:pb-14 lg:pt-10">
        <nav aria-label="パンくず" className="text-xs text-white/75">
          <ol className="flex flex-wrap items-center justify-center gap-1">
            <li>
              <Link href="/" className="hover:text-white hover:underline">
                バトレコ
              </Link>
            </li>
            <li aria-hidden>
              <LuChevronRight />
            </li>
            <li>
              <Link href={GUIDE_INDEX.path} className="hover:text-white hover:underline">
                {GUIDE_INDEX.navLabel}
              </Link>
            </li>
          </ol>
        </nav>
        <h1 className="text-balance text-2xl font-black leading-snug tracking-tight lg:text-4xl">{page.h1}</h1>
        {/* 導入は数行になるので、狭い幅では左寄せにする(中央寄せの長文は行頭がそろわず読みにくい) */}
        <p className="max-w-xl text-left text-sm leading-relaxed text-white/85 sm:text-center sm:text-balance lg:text-base">{page.lead}</p>
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-2 pt-8 sm:px-4 lg:gap-14 lg:pt-12">
        {/* このページの内容。節へ飛べる */}
        <nav
          aria-label="このページの内容"
          className="rounded-2xl border border-default-200 bg-content1 px-4 py-3 lg:px-6 lg:py-4"
        >
          <p className="text-xs font-bold text-default-500">このページの内容</p>
          <ol className="flex flex-col gap-1 pt-2 text-sm lg:text-base">
            {page.sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="text-primary hover:underline">
                  {section.heading}
                </a>
              </li>
            ))}
            <li>
              <a href="#faq" className="text-primary hover:underline">
                よくある質問
              </a>
            </li>
          </ol>
        </nav>

        {page.sections.map((section) => (
          // scroll-mt: 固定ヘッダーのぶん、飛んだ先の見出しが隠れないようにする
          <section
            key={section.id}
            id={section.id}
            className="flex scroll-mt-20 flex-col gap-4 lg:scroll-mt-32"
          >
            <h2 className="flex items-center gap-2.5 text-balance text-xl font-black leading-snug lg:text-2xl">
              <span aria-hidden className="brand-gradient h-6 w-1.5 shrink-0 rounded-full" />
              {section.heading}
            </h2>
            <div className="flex flex-col gap-3 text-sm leading-relaxed text-default-700 lg:text-base">
              {section.body}
            </div>
            {section.images && (
              <div className="flex flex-wrap items-end justify-center gap-4 pt-2 lg:gap-6">
                {section.images.map((image) => (
                  <PhoneMock
                    key={image.src}
                    src={image.src}
                    alt={image.alt}
                    sizeClass={section.images!.length > 1 ? "w-36 lg:w-52" : "w-44 lg:w-60"}
                  />
                ))}
              </div>
            )}
          </section>
        ))}

        <section id="faq" className="flex scroll-mt-20 flex-col gap-4 lg:scroll-mt-32">
          <h2 className="flex items-center gap-2.5 text-balance text-xl font-black leading-snug lg:text-2xl">
            <span aria-hidden className="brand-gradient h-6 w-1.5 shrink-0 rounded-full" />
            よくある質問
          </h2>
          <div className="flex flex-col gap-3">
            {page.faqs.map((faq) => (
              <div
                key={faq.question}
                className="flex flex-col gap-1.5 rounded-2xl border border-default-200 bg-content1 px-4 py-3 lg:px-6 lg:py-4"
              >
                <h3 className="text-balance text-sm font-bold leading-snug lg:text-base">{faq.question}</h3>
                <p className="text-sm leading-relaxed text-default-600 lg:text-base">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>

        <GuideCta
          placement={`guide_${page.slug}`}
          memberHref={page.memberLink.href}
          memberLabel={page.memberLink.label}
        />

        {/* ほかの使い方へ。使い方のページどうしと、一覧・トップをつなぐ */}
        <nav aria-label="ほかの使い方" className="flex flex-col gap-3">
          <h2 className="text-base font-black lg:text-lg">ほかの使い方</h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {others.map((other) => (
              <li key={other.slug}>
                <GuideLinkCard page={other} />
              </li>
            ))}
          </ul>
          <Link
            href={GUIDE_INDEX.path}
            className="group inline-flex items-center gap-1 self-start text-sm font-bold text-primary hover:underline"
          >
            使い方の一覧を見る
            <LuChevronRight className="shrink-0 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </nav>
      </div>
    </div>
  );
}

// 使い方のページへのリンク(一覧と「ほかの使い方」で共通)
export function GuideLinkCard({ page }: { page: GuidePage }) {
  return (
    <Link
      href={guidePath(page.slug)}
      className="group flex h-full items-start gap-3 rounded-2xl border border-default-200 bg-content1 px-4 py-3 transition-shadow hover:shadow-md"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-lg text-primary">
        {page.icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-bold leading-snug lg:text-base">{page.navLabel}</span>
        {/* text-balance: 行末に 1〜2 文字だけ残る折り返しを避ける */}
        <span className="text-balance text-xs leading-relaxed text-default-500 lg:text-sm">
          {page.summary}
        </span>
      </span>
      <LuChevronRight className="mt-1 shrink-0 text-default-400 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
