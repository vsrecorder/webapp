import Link from "next/link";

import { LuChevronRight, LuExternalLink } from "react-icons/lu";

import PokemonSprite from "@app/components/atoms/PokemonSprite";
import BackLink from "@app/components/molecules/BackLink";
import CityleagueHubShareButtons from "@app/components/molecules/CityleagueHubShareButtons";
import CitationNote from "@app/components/organisms/Citation/CitationNote";

import {
  YearDeckRow,
  YearDeckSummary,
  cityleagueYearReviewHeading,
  cityleagueYearReviewLead,
  cityleagueYearReviewPath,
  monthDayText,
  percentText,
} from "@app/utils/cityleagueYearReview";
import { CITYLEAGUE_SHOPS_PATH, CITYLEAGUE_SHOPS_TITLE } from "@app/utils/cityleagueShop";
import { CityleagueYearReview as YearReview } from "@app/utils/cityleagueYearReviewServer";
import { VSLAB_PUBLIC_ORIGIN, vslabArchetypePageUrl } from "@app/utils/similarDecks";

/*
 * 年ごとのシティリーグのまとめ。数字を、引用しやすい形(文・表のように読める棒の一覧)で並べる。
 *
 * 棒はどれも「大きさを比べる」ためのもので、系列は 1 つ。色は 1 色(primary)だけにして、
 * 値は必ず文字でも出す(棒は飾りとして読み上げから外す)。行がそのまま表の役目をする。
 */

// 優勝デッキのランキングに出す数
const OVERALL_TOP = 10;
// 環境ごと・月ごとに出す数
const ENVIRONMENT_TOP = 5;
const MONTH_TOP = 3;
// 都道府県は上位だけ先に見せ、残りは畳む
const PREFECTURE_TOP = 10;

const CARD = "rounded-xl border border-default-200 bg-content1";
const H2 = "text-base font-black text-default-800";
const NOTE = "text-tiny leading-relaxed text-default-500";

const number = (value: number) => value.toLocaleString("ja-JP");

// 大きさを比べる棒。根元(左)は角を立て、先(右)だけ丸める。0 のときは出さない
function Bar({ value, max }: { value: number; max: number }) {
  const width = max > 0 && value > 0 ? Math.max((value / max) * 100, 1.5) : 0;

  return (
    <span aria-hidden className="block h-2 w-full rounded-r bg-default-100">
      <span className="block h-full rounded-r bg-primary" style={{ width: `${width}%` }} />
    </span>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-1">
        <h2 className={H2}>{title}</h2>
        {note && <p className={NOTE}>{note}</p>}
      </div>
      {children}
    </section>
  );
}

// 見出しの数字。単位は見出し(「大会数」など)が言っているので、数字だけを大きく出す
function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className={`${CARD} flex flex-col gap-0.5 px-3 py-2.5`}>
      <span className="text-tiny font-bold text-default-500">{label}</span>
      <span className="text-2xl font-black leading-tight text-default-800 tabular-nums">
        {value}
      </span>
    </div>
  );
}

// デッキのスプライト(名前は隣に文字で出すので、読み上げからは外す)
function DeckSprites({ row, size }: { row: YearDeckRow; size: number }) {
  return (
    <span aria-hidden className="flex shrink-0 items-end">
      {(row.sprites.length > 0 ? row.sprites.slice(0, 2) : [null]).map((id, index) => (
        <PokemonSprite key={index} id={id} name={row.name} decorativeWhenEmpty size={size} />
      ))}
    </span>
  );
}

// 優勝デッキのランキング(分類のある期間ぜんぶ)。種類の名前からバトラボの種類のページへ
function DeckRanking({ summary }: { summary: YearDeckSummary }) {
  const rows = summary.rows.filter((row) => row.wins > 0).slice(0, OVERALL_TOP);
  const max = rows[0]?.wins ?? 0;

  return (
    <ol className={`${CARD} flex flex-col divide-y divide-default-100 px-3`}>
      {rows.map((row, index) => (
        <li key={row.id} className="flex items-center gap-2 py-2.5">
          <span className="w-5 shrink-0 text-right text-tiny font-bold text-default-400 tabular-nums">
            {index + 1}
          </span>
          <DeckSprites row={row} size={32} />
          {/* デッキ名は 1 行を丸ごと使う(数字と並べると、幅の狭い端末で名前が「ドラパ…」と切れる) */}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <a
              href={vslabArchetypePageUrl(row.id)}
              target="_blank"
              rel="noopener"
              className="w-fit max-w-full text-sm font-bold leading-snug text-default-800 hover:underline"
            >
              {row.name}
            </a>
            <Bar value={row.wins} max={max} />
            <p className="flex flex-wrap gap-x-2 text-tiny text-default-500 tabular-nums">
              <span>
                優勝 <span className="text-sm font-black text-default-800">{number(row.wins)}</span>
                回（{percentText(row.wins, summary.events)}）
              </span>
              <span className="text-default-400">
                入賞 {number(row.decks)}デッキ（{percentText(row.decks, summary.decks)}）
              </span>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

// 環境ごと・月ごとの、優勝の多いデッキ(上位だけ)
function CompactRanking({ summary, top }: { summary: YearDeckSummary; top: number }) {
  const rows = summary.rows.filter((row) => row.wins > 0).slice(0, top);

  return (
    <ol className="flex flex-col gap-1.5">
      {rows.map((row, index) => (
        <li key={row.id} className="flex items-center gap-2">
          <span className="w-4 shrink-0 text-right text-tiny font-bold text-default-400 tabular-nums">
            {index + 1}
          </span>
          <DeckSprites row={row} size={24} />
          <span className="min-w-0 flex-1 text-tiny font-bold leading-snug text-default-700">
            {row.name}
          </span>
          <span className="shrink-0 text-tiny text-default-500 tabular-nums">
            {number(row.wins)}回（{percentText(row.wins, summary.events)}）
          </span>
        </li>
      ))}
    </ol>
  );
}

// 環境・月の枠の見出し。そのまとめのページへ送る
function BlockHeading({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <Link href={href} className="group flex items-center justify-between gap-2 active:opacity-70">
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-bold text-default-800 group-hover:underline">
          {title}
        </span>
        <span className="text-tiny text-default-400 tabular-nums">{detail}</span>
      </span>
      <LuChevronRight aria-hidden className="shrink-0 text-default-300" />
    </Link>
  );
}

const LINK_CHIP =
  "inline-flex w-fit max-w-full items-center gap-1 rounded-full border border-default-200 bg-content1 px-3 py-1.5 text-tiny font-bold text-default-700 hover:text-default-900 active:opacity-70";

export default function CityleagueYearReview({ review }: { review: YearReview }) {
  const { year, events, deck } = review;
  const heading = cityleagueYearReviewHeading(year);
  const path = cityleagueYearReviewPath(year);
  const monthMax = Math.max(...events.months.map((month) => month.count));
  const prefectureMax = events.prefectures[0]?.count ?? 0;
  const restPrefectures = events.prefectures.slice(PREFECTURE_TOP);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-7 px-3 pt-4 pb-8">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <BackLink href="/cityleague_results" label="シティリーグ結果" />
          <CityleagueHubShareButtons path={path} title={heading} utmCampaign="cityleague_year" />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-tiny font-bold text-primary">YEAR</span>
          <h1 className="text-xl font-black leading-snug text-default-800">{heading}</h1>
          {cityleagueYearReviewLead(year, events, deck?.overall ?? null).map((line) => (
            <p key={line} className="text-sm leading-relaxed text-default-600">
              {line}
            </p>
          ))}
        </div>
      </div>

      <Section title="開催の規模">
        <div className="grid grid-cols-3 gap-2">
          <Tile label="大会数" value={number(events.total)} />
          <Tile label="都道府県" value={number(events.prefectures.length)} />
          <Tile label="店舗" value={number(events.shops)} />
        </div>
        <p className={NOTE}>
          リーグ別：
          {events.leagues
            .map((league) => `${league.title}リーグ ${number(league.count)}大会`)
            .join(" / ")}
        </p>
      </Section>

      <Section title="月ごとの大会数" note="月を押すと、その月の入賞デッキ一覧を開きます。">
        <ol className={`${CARD} flex flex-col px-3 py-1.5`}>
          {events.months.map((month) => {
            const row = (
              <>
                <span className="w-8 shrink-0 text-tiny font-bold text-default-600 tabular-nums">
                  {month.month}月
                </span>
                {month.count > 0 ? (
                  <span className="flex-1">
                    <Bar value={month.count} max={monthMax} />
                  </span>
                ) : (
                  <span className="flex-1 text-tiny text-default-400">開催なし</span>
                )}
                <span className="w-14 shrink-0 text-right text-tiny font-bold text-default-700 tabular-nums">
                  {month.count > 0 ? `${number(month.count)}大会` : ""}
                </span>
              </>
            );

            return (
              <li key={month.monthKey}>
                {month.count > 0 ? (
                  <Link
                    href={`/cityleague_results/months/${month.monthKey}`}
                    className="flex items-center gap-2 py-1.5 hover:bg-default-50 active:opacity-70"
                  >
                    {row}
                  </Link>
                ) : (
                  <div className="flex items-center gap-2 py-1.5">{row}</div>
                )}
              </li>
            );
          })}
        </ol>
      </Section>

      <Section title="都道府県ごとの大会数">
        <div className={`${CARD} flex flex-col gap-2 px-3 py-2.5`}>
          <ol className="flex flex-col gap-1.5">
            {events.prefectures.slice(0, PREFECTURE_TOP).map((prefecture, index) => (
              <li key={prefecture.id} className="flex items-center gap-2">
                <span className="w-4 shrink-0 text-right text-tiny font-bold text-default-400 tabular-nums">
                  {index + 1}
                </span>
                <span className="w-16 shrink-0 text-tiny font-bold text-default-700">
                  {prefecture.name}
                </span>
                <span className="flex-1">
                  <Bar value={prefecture.count} max={prefectureMax} />
                </span>
                <span className="w-14 shrink-0 text-right text-tiny font-bold text-default-700 tabular-nums">
                  {number(prefecture.count)}大会
                </span>
              </li>
            ))}
          </ol>

          {restPrefectures.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer list-none text-tiny font-bold text-primary [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">
                  {PREFECTURE_TOP + 1}位より下の{restPrefectures.length}都道府県も見る
                </span>
                <span className="hidden group-open:inline">閉じる</span>
              </summary>
              <ol
                start={PREFECTURE_TOP + 1}
                className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 min-[480px]:grid-cols-3"
              >
                {restPrefectures.map((prefecture) => (
                  <li
                    key={prefecture.id}
                    className="flex items-baseline justify-between gap-2 text-tiny"
                  >
                    <span className="truncate text-default-700">{prefecture.name}</span>
                    <span className="shrink-0 text-default-500 tabular-nums">
                      {number(prefecture.count)}大会
                    </span>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      </Section>

      {deck && (
        <>
          <Section
            title="優勝デッキランキング"
            note={
              <>
                デッキの分類がある{monthDayText(deck.overall.firstDate)}〜
                {monthDayText(deck.overall.lastDate)}の、オープンリーグ{number(deck.overall.events)}
                大会の集計です。入賞は、ベスト16までの入賞デッキ{number(deck.overall.decks)}
                件のうちの数です。割合は、優勝は大会数、入賞は入賞デッキの数に対するものです。デッキ名を押すと、バトラボの採用カードのページを開きます。
              </>
            }
          >
            <DeckRanking summary={deck.overall} />
          </Section>

          {deck.environments.length > 0 && (
            <Section title="環境ごとの優勝デッキ" note="環境が変わる前と後で、優勝の多いデッキを比べます。">
              <div className="grid grid-cols-1 gap-2 min-[560px]:grid-cols-2">
                {deck.environments.map((environment) => (
                  <div key={environment.id} className={`${CARD} flex flex-col gap-2 px-3 py-2.5`}>
                    <BlockHeading
                      href={`/cityleague_results/environments/${environment.id}`}
                      title={`『${environment.title}』環境`}
                      detail={`${monthDayText(environment.summary.firstDate)}〜${monthDayText(environment.summary.lastDate)}・オープンリーグ${number(environment.summary.events)}大会`}
                    />
                    <CompactRanking summary={environment.summary} top={ENVIRONMENT_TOP} />
                  </div>
                ))}
              </div>
            </Section>
          )}

          {deck.months.length > 0 && (
            <Section title="月ごとの優勝デッキ">
              <div className="grid grid-cols-1 gap-2 min-[560px]:grid-cols-2">
                {deck.months.map((month) => (
                  <div key={month.monthKey} className={`${CARD} flex flex-col gap-2 px-3 py-2.5`}>
                    <BlockHeading
                      href={`/cityleague_results/months/${month.monthKey}`}
                      title={`${month.month}月`}
                      detail={`${monthDayText(month.summary.firstDate)}〜${monthDayText(month.summary.lastDate)}・オープンリーグ${number(month.summary.events)}大会`}
                    />
                    <CompactRanking summary={month.summary} top={MONTH_TOP} />
                  </div>
                ))}
              </div>
            </Section>
          )}
        </>
      )}

      <Section title="集計について">
        <ul className={`${NOTE} flex list-disc flex-col gap-1 pl-5`}>
          <li>
            大会数は、結果が掲載されたシティリーグ（オープン・ジュニア・シニア）を数えています。結果が載りしだい、数字は増えます。
          </li>
          {deck ? (
            <li>
              デッキの集計は、デッキの分類がある{monthDayText(deck.overall.firstDate)}
              以降のオープンリーグが対象です。それより前の大会には、デッキの分類がありません。
            </li>
          ) : (
            <li>デッキの集計は、いま表示できません。時間をおいて開き直してください。</li>
          )}
          <li>
            入賞は、ベスト16までに入り、デッキコードが公開されたデッキを数えています。デッキの分類はバトラボによるものです。
          </li>
        </ul>
      </Section>

      <section className="flex flex-col gap-2">
        <h2 className={H2}>くわしく見る</h2>
        <div className="flex flex-wrap gap-2">
          <Link href="/cityleague_results/months" className={LINK_CHIP}>
            開催月から探す
          </Link>
          <Link href="/cityleague_results/seasons" className={LINK_CHIP}>
            シーズンから探す
          </Link>
          <Link href="/cityleague_results/environments" className={LINK_CHIP}>
            環境から探す
          </Link>
          <Link href={CITYLEAGUE_SHOPS_PATH} className={LINK_CHIP}>
            {CITYLEAGUE_SHOPS_TITLE}
          </Link>
          <a href={VSLAB_PUBLIC_ORIGIN} target="_blank" rel="noopener" className={LINK_CHIP}>
            バトラボで環境を分析する
            <LuExternalLink aria-hidden className="shrink-0 text-xs" />
          </a>
        </div>
      </section>

      <CitationNote path={path} title={heading} placement="cityleague_year" />
    </div>
  );
}
