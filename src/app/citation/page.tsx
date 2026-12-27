import type { Metadata } from "next";
import Link from "next/link";

import {
  CITATION_PAGE_TITLE,
  CITATION_PATH,
  CONTACT_FORM_URL,
  citationText,
  citationUrl,
} from "@app/utils/citation";
import { VSLAB_PUBLIC_ORIGIN } from "@app/utils/similarDecks";
import { cityleagueDateTitleLines, formatDateParam } from "@app/utils/cityleagueDate";
import { staticPageMetadata } from "@app/utils/staticPageMeta";

/*
 * データの引用について(利用条件)。
 *
 * 環境のまとめを書く人が、集計の出典としてバトレコの開催日のページを引いていた。引用してよいのか・
 * どう書けばよいのかがどこにも無かったので、条件と出典の書き方をここにまとめる。有料の記事でも
 * 引かれていたので、有料・収益化でも同じ条件だと明記する。
 *
 * 文面を変えるときは、一覧ページの下の案内(organisms/Citation/CitationNote)と食い違わないようにする。
 */
export function generateMetadata(): Metadata {
  return staticPageMetadata({
    path: CITATION_PATH,
    title: CITATION_PAGE_TITLE,
    description:
      "バトレコのシティリーグ結果や集計は、出典を書けばブログ・note・動画・SNSで引用できます。引用できるもの、出典の書き方、ご遠慮いただきたいことをまとめています。",
  });
}

// 出典の書き方の例に使うページ(開催日の一覧)。題名は、そのページの見出しと同じ作り方にする
const EXAMPLE_DATE = "2026-12-26";
const EXAMPLE = {
  title: cityleagueDateTitleLines(formatDateParam(EXAMPLE_DATE)).join(""),
  path: `/cityleague_results/dates/${EXAMPLE_DATE}`,
};

const TEXT_LINK = "text-primary hover:underline font-medium";

function Section({
  title,
  last,
  children,
}: {
  title: string;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`px-6 py-5 text-sm leading-relaxed ${
        last ? "" : "border-b border-neutral-100 dark:border-neutral-800"
      }`}
    >
      <h2 className="font-bold text-foreground mb-2.5">{title}</h2>
      <div className="flex flex-col gap-2.5 text-neutral-600 dark:text-neutral-400">{children}</div>
    </section>
  );
}

function Items({ children }: { children: React.ReactNode }) {
  return <ul className="flex list-disc flex-col gap-1.5 pl-5">{children}</ul>;
}

export default function Page() {
  const example = citationText({ title: EXAMPLE.title, url: citationUrl(EXAMPLE.path) });

  return (
    <div className="flex flex-col">
      <div className="-mx-2 bg-linear-to-br from-slate-600 via-slate-700 to-neutral-800 text-white px-6 py-10 flex flex-col items-center gap-2 text-center">
        <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Data</span>
        <h1 className="text-2xl font-black">{CITATION_PAGE_TITLE}</h1>
      </div>

      <div className="max-w-3xl mx-auto w-full px-4 pt-8 pb-12 flex flex-col gap-4">
        <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shadow-sm overflow-hidden">
          <Section title="出典を書けば、引用できます">
            <p>
              バトレコに掲載しているシティリーグの結果や集計は、ブログ・note・動画・SNS
              などで引用していただけます。出典を書いていただければ、事前の連絡は要りません。
              有料の記事や、収益化している動画でも同じです。
            </p>
            <p>
              対象は、ログインしなくても見られるページ（
              <Link href="/cityleague_results" className={TEXT_LINK}>
                シティリーグ結果
              </Link>
              ・
              <Link href="/deck_meta" className={TEXT_LINK}>
                対戦環境分析
              </Link>
              ）と、姉妹サイトの
              <a href={VSLAB_PUBLIC_ORIGIN} rel="noopener" className={TEXT_LINK}>
                バトラボ
              </a>
              です。利用者が記録した対戦やデッキ（本人だけが見られるもの）は含みません。
            </p>
          </Section>

          <Section title="引用できるもの">
            <Items>
              <li>
                大会ごとの結果（順位・入賞デッキ）と、開催日・開催月・シーズン・環境ごとの一覧
              </li>
              <li>優勝デッキの内訳や、デッキの使用率などの集計</li>
              <li>バトレコが付けているデッキの分類名（例: ドラパルトex）</li>
              <li>画面のスクリーンショット</li>
            </Items>
            <p>
              数字を自分で数え直したり、ほかのサイトの情報と合わせたりして使っていただいても構いません。
            </p>
          </Section>

          <Section title="出典の書き方">
            <p>
              「バトレコ」というサイト名と、引用したページの URL（リンク）を書いてください。
            </p>
            <p className="rounded-lg bg-neutral-100 px-3 py-2 text-xs break-all text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
              {example}
            </p>
            <Items>
              <li>
                開催日・開催月・シーズン・環境ごとの一覧には、いちばん下にコピーできる出典の一行があります。
              </li>
              <li>動画では、概要欄に書いていただければ十分です。</li>
              <li>
                自分で数え直した数字や、ほかの情報と合わせた集計でも、元にしたページを出典に書いてください。
              </li>
            </Items>
          </Section>

          <Section title="元になっている情報">
            <p>
              大会の結果（順位・選手名・デッキコード）は、ポケモンカードゲームの公式サイト（プレイヤーズクラブ）で公開されている情報をもとにしています。
              バトレコが引用を認められるのは、バトレコが作った集計・分類・画面の部分です。
            </p>
            <p>
              カードの画像や名称など、公式の情報そのものの権利は、それぞれの権利者にあります。カードの画像を含む画面を使うときは、権利者の定める決まりに従ってください（
              <Link href="/policy" className={TEXT_LINK}>
                本サービスにつきまして
              </Link>
              ）。
            </p>
          </Section>

          <Section title="ご遠慮いただきたいこと">
            <Items>
              <li>出典を書かずに、結果や集計を載せること</li>
              <li>ページの内容をまとめて複製し、別のサイトやサービスとして公開すること</li>
              <li>
                プログラムで短い間隔のアクセスを繰り返し、データをまとめて取得すること（サーバに負荷がかかるためです。まとまったデータが必要なときは、ご相談ください）
              </li>
              <li>入賞者の名前を、その人を中傷する目的で使うこと</li>
            </Items>
          </Section>

          <Section title="内容の正確さについて">
            <p>
              結果の掲載が遅れたり、デッキの分類が実際と違ったりすることがあります。正確な結果は、公式サイトで確認してください。
              誤りを見つけたときは、お問い合わせフォームから教えていただけると助かります。
            </p>
          </Section>

          <Section title="お問い合わせ" last>
            <p>
              引用の条件で分からないことがあれば、
              <a
                href={CONTACT_FORM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={TEXT_LINK}
              >
                お問い合わせフォーム
              </a>
              からご連絡ください。引用していただいた記事や動画を、X（
              <a
                href="https://x.com/vsrecorder_mobi"
                target="_blank"
                rel="noopener noreferrer"
                className={TEXT_LINK}
              >
                @vsrecorder_mobi
              </a>
              ）で教えていただけると、うれしいです。
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}
