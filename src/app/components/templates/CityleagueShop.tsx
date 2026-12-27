import Link from "next/link";

import { LuChevronRight, LuExternalLink } from "react-icons/lu";

import BackLink from "@app/components/molecules/BackLink";
import CityleagueHubShareButtons from "@app/components/molecules/CityleagueHubShareButtons";
import CitationNote from "@app/components/organisms/Citation/CitationNote";
import { formatCityleagueWinner } from "@app/components/organisms/Cityleague/CityleagueEventLinkList";

import { OfficialEventType } from "@app/types/official_event";
import { formatEventMonthDay } from "@app/utils/cityleague";
import { cityleagueLeagueTitle } from "@app/utils/cityleagueRank";
import {
  CITYLEAGUE_SHOPS_PATH,
  CITYLEAGUE_SHOPS_TITLE,
  CityleagueShopSummary,
  CityleagueShopType,
  cityleagueShopAddress,
  cityleagueShopDisplayName,
  cityleagueShopEventName,
  cityleagueShopHeading,
  cityleagueShopLead,
  cityleagueShopLeagueText,
  cityleagueShopPath,
  cityleagueShopPeriodText,
  cityleagueShopPrefectureAnchor,
  cityleagueShopSiteHost,
  cityleagueShopSiteUrl,
  cityleagueShopWinnerDecksSentence,
} from "@app/utils/cityleagueShop";
import { CityleagueShopWinners } from "@app/utils/cityleagueShopServer";
import { CITYLEAGUE_UPCOMING_PATH } from "@app/utils/cityleagueUpcoming";
import { formatJSTDateWithWeekday, formatJSTTime } from "@app/utils/date";

type Props = {
  shop: CityleagueShopType;
  summary: CityleagueShopSummary;
  winners: CityleagueShopWinners;
  // この店舗でこれから開催されるシティリーグ(開催日の早い順)
  scheduled: OfficialEventType[];
  // 同じ都道府県のほかの店舗(大会の多い順)
  otherShops: CityleagueShopType[];
};

/*
 * 店舗(会場)ごとのシティリーグ結果。その店舗で開かれた大会を、新しい順に年ごとに並べる。
 *
 * 店舗や主催者が「うちの大会の結果」として案内できる行き先にする。大会ごとの個別ページ・
 * 開催日や開催月のまとめは全国の大会が並ぶので、1 つの店舗の大会だけを見る場所が無かった。
 *
 * 中身はサーバで描く(行は大会ごとに 1 つのリンク。多い店舗で 160 件ほど)。
 * 個別ページへ進むときの骨格の手がかりは、Layout の CityleagueResultHintPrefetcher が拾う。
 */

const CARD = "rounded-xl border border-default-200 bg-content1";
const H2 = "text-base font-black text-default-800";
const NOTE = "text-tiny leading-relaxed text-default-500";
const LIST =
  "flex flex-col divide-y divide-default-100 overflow-hidden rounded-2xl border border-default-100 bg-content1";
const ROW = "flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-default-50";

const number = (value: number) => value.toLocaleString("ja-JP");

// 「12月19日(土)」。年は見出しにあるので繰り返さない
function monthDayWithWeekday(date: string): string {
  const weekday = /\((.)\)$/.exec(formatJSTDateWithWeekday(date))?.[1];

  return `${formatEventMonthDay(date)}${weekday ? `(${weekday})` : ""}`;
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

// 見出しの数字。単位は見出しが言っているので、値だけを大きく出す
function Tile({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className={`${CARD} flex min-w-0 flex-col gap-0.5 px-3 py-2.5`}>
      <span className="text-tiny font-bold text-default-500">{label}</span>
      <span className="text-lg font-black leading-tight text-default-800 tabular-nums">
        {value}
      </span>
    </div>
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <dt className="w-20 shrink-0 text-tiny font-bold text-default-500">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm leading-relaxed text-default-800 [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}

export default function TemplateCityleagueShop({
  shop,
  summary,
  winners,
  scheduled,
  otherShops,
}: Props) {
  const name = cityleagueShopDisplayName(shop);
  const heading = cityleagueShopHeading(shop);
  const path = cityleagueShopPath(shop.shop_id);
  const address = cityleagueShopAddress(shop);
  const eventName = cityleagueShopEventName(shop);
  const siteUrl = cityleagueShopSiteUrl(shop.url);
  const winnerDecks = cityleagueShopWinnerDecksSentence(winners.decks, winners.classifiedEvents);
  const hasPrefecture = shop.prefecture_id > 0;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-7 px-3 pt-4 pb-8">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <BackLink href={CITYLEAGUE_SHOPS_PATH} label={CITYLEAGUE_SHOPS_TITLE} />
          <CityleagueHubShareButtons path={path} title={heading} utmCampaign="cityleague_shop" />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-tiny font-bold text-primary">SHOP</span>
          <h1 className="text-xl font-black leading-snug text-default-800">
            {/* 店舗名の途中ではなく、「の」の後ろで折る */}
            <span className="[overflow-wrap:anywhere]">{name}の</span>
            <span className="inline-block">シティリーグ結果</span>
          </h1>
          <p className="text-sm leading-relaxed text-default-600">
            {cityleagueShopLead(shop, summary)}
          </p>
          {winnerDecks && (
            <p className="text-sm leading-relaxed text-default-600">{winnerDecks}</p>
          )}
        </div>
      </div>

      <Section title="開催の記録">
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,5fr)] gap-2">
          <Tile label="大会数" value={number(summary.total)} />
          <Tile
            label="期間"
            // 幅が足りないときは「〜」の後ろで折る(年月の途中「2026 / 年12月」では折らない)
            value={cityleagueShopPeriodText(summary)
              .split(/(?<=〜)/)
              .map((part) => (
                <span key={part} className="inline-block whitespace-nowrap">
                  {part}
                </span>
              ))}
          />
        </div>
        <p className={NOTE}>リーグ別：{cityleagueShopLeagueText(summary)}</p>
      </Section>

      <Section title="店舗・会場の情報">
        <dl className={`${CARD} flex flex-col divide-y divide-default-100 px-3`}>
          <InfoRow label="名称">{name}</InfoRow>
          {/* 結果の一覧や個別ページは、大会の側の表記で店舗名を出している */}
          {eventName && <InfoRow label="大会での表記">{eventName}</InfoRow>}
          {address && <InfoRow label="所在地">{address}</InfoRow>}
          {/* 店舗の外の会場(ホールなど)で開いた・店舗が移転した、のどちらか */}
          {shop.venue_address && <InfoRow label="直近の会場">{shop.venue_address}</InfoRow>}
          {siteUrl && (
            <InfoRow label="店舗のサイト">
              {/* 店舗が公式サイトに登録している URL。バトレコが確かめたものではないので nofollow */}
              <a
                href={siteUrl}
                target="_blank"
                rel="noopener nofollow"
                className="inline-flex max-w-full items-center gap-1 font-bold text-primary hover:underline"
              >
                <span className="truncate">{cityleagueShopSiteHost(siteUrl)}</span>
                <LuExternalLink aria-hidden className="h-3 w-3 shrink-0" />
              </a>
            </InfoRow>
          )}
        </dl>
        <p className={NOTE}>
          {!shop.listed &&
            "この店舗・会場は、いまは公式サイトの店舗一覧に載っていません。名称と所在地は、最後に開催された大会のものです。"}
          {shop.current &&
            `名称と所在地は、最後に開催された大会のものです。公式サイトの店舗一覧には、いまは「${shop.current.name}」（${shop.current.address}）として載っています。`}
          {shop.venue_address &&
            "「直近の会場」は、最後に開催された大会の会場です。所在地と違うのは、店舗の外の会場で開催されたか、店舗が移転したためです。"}
          バトレコは、店舗が運営するサイトではありません。営業時間や大会の受付については、店舗または公式サイトでご確認ください。
        </p>
      </Section>

      {scheduled.length > 0 && (
        <Section title="開催予定のシティリーグ" note="5週間先までの予定です。開催後に結果を掲載します。">
          <ul className={LIST}>
            {scheduled.map((event) => {
              const startTime = formatJSTTime(event.started_at);

              return (
                <li key={event.id}>
                  <Link href={`/cityleague_results/${event.id}`} className={ROW}>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-bold text-small">
                        {formatJSTDateWithWeekday(event.date)}
                      </span>
                      <span className="text-tiny text-default-400">
                        {[`${event.league_title}リーグ`, startTime ? `${startTime}〜` : ""]
                          .filter((text) => text !== "")
                          .join(" / ")}
                      </span>
                    </span>
                    <LuChevronRight aria-hidden className="shrink-0 text-default-300" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Section
        title="これまでの大会"
        note="大会を押すと、優勝からベスト16までの入賞デッキを開きます。"
      >
        <div className="flex flex-col gap-5">
          {summary.years.map((group) => (
            <div key={group.year} className="flex flex-col gap-1.5">
              <h3 className="px-0.5 font-bold text-small text-default-700">
                {group.year}年
                <span className="pl-1.5 font-normal text-tiny text-default-400">
                  {number(group.events.length)}大会
                </span>
              </h3>

              <ul className={LIST}>
                {group.events.map((event) => {
                  const winner = winners.byEventId[event.official_event_id];
                  const league = cityleagueLeagueTitle(event.league_type);

                  return (
                    <li key={event.official_event_id}>
                      <Link href={`/cityleague_results/${event.official_event_id}`} className={ROW}>
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className="flex flex-wrap items-baseline gap-x-2">
                            <span className="font-bold text-small">
                              {monthDayWithWeekday(event.date)}
                            </span>
                            {league && (
                              <span className="text-tiny text-default-400">{league}リーグ</span>
                            )}
                          </span>
                          {winner && (
                            <span className="truncate text-tiny text-default-500">
                              優勝：{formatCityleagueWinner(winner)}
                            </span>
                          )}
                        </span>
                        <LuChevronRight aria-hidden className="shrink-0 text-default-300" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <p className={NOTE}>
          結果が掲載されている大会だけを並べています。優勝デッキの種類は、分類のある2026年9月26日以降の大会に表示しています。
        </p>
      </Section>

      {otherShops.length > 0 && (
        <Section title={`${shop.prefecture_name}のほかの店舗`}>
          <ul className={LIST}>
            {otherShops.map((other) => (
              <li key={other.shop_id}>
                <Link href={cityleagueShopPath(other.shop_id)} className={ROW}>
                  <span className="min-w-0 truncate font-bold text-small">
                    {cityleagueShopDisplayName(other)}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <span className="font-bold text-tiny text-default-500 tabular-nums">
                      {number(other.event_count)}大会
                    </span>
                    <LuChevronRight aria-hidden className="text-default-300" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <nav aria-label="ほかの探し方" className="flex flex-wrap gap-2">
        {[
          hasPrefecture
            ? {
                href: `${CITYLEAGUE_SHOPS_PATH}#${cityleagueShopPrefectureAnchor(shop.prefecture_id)}`,
                label: `${shop.prefecture_name}の店舗をすべて見る`,
              }
            : { href: CITYLEAGUE_SHOPS_PATH, label: "店舗の一覧を見る" },
          { href: CITYLEAGUE_UPCOMING_PATH, label: "開催予定の大会" },
          { href: "/cityleague_results", label: "最新のシティリーグ結果" },
        ].map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="inline-flex w-fit max-w-full items-center rounded-full border border-default-200 bg-content1 px-3 py-1.5 text-tiny font-bold text-default-700 hover:text-default-900 active:opacity-70"
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* 記事や動画で引用する人へ: コピーできる出典の一行と、引用の条件へのリンク */}
      <CitationNote path={path} title={heading} placement="cityleague_shop" />
    </div>
  );
}
