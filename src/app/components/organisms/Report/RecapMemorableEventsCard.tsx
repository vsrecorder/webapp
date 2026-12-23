"use client";

import { getImageProps } from "next/image";
import { LuFlag, LuGlobe } from "react-icons/lu";

import RecapCardFrame, { TONE } from "@app/components/organisms/Report/RecapCardFrame";
import { YearMemorableEventType } from "@app/types/year_report";
import { periodPossessive, type RecapPeriod } from "@app/utils/recapPeriod";
import { tagTextColor } from "@app/utils/tagColor";

type Props = {
  period: RecapPeriod;
  // 格と結果の順に最大3件(BFF /api/users/[id]/report/year が選ぶ。選び方は utils/yearHighlights)
  events: YearMemorableEventType[];
};

const t = TONE.indigo;

const TYPE_ICON_SIZE = 44;

// "2026-12-20" → "12月20日"
function eventDateLabel(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  if (!month || !day) return "";
  return `${month}月${day}日`;
}

/*
 * 大会名は長さがまちまちなので、2行に収まる範囲で字を詰める(それでも溢れるぶんは省略する)。
 * 本文に使える幅は 904px。
 *
 * 2行になる大きさは、3件とも2行になってもカードの高さ(1350px)に収まる値にしてある。
 * 行の余白・勝敗の数字の大きさと合わせて決めているので、どれかを大きくするときは
 * 長い大会名を3件並べて、見出しと注記が詰まらないか撮って確かめること。
 */
function titleFontSize(title: string): number {
  const length = [...title].length;
  if (length <= 16) return 52;
  if (length <= 34) return 42;
  return 38;
}

// 1件の上下の余白
const ROW_PADDING = 24;

/*
 * 年のレポートの「思い出の大会」。その年の大会から、舞台の格と結果の順に3つを並べる。
 *
 * 1件ごとに、日付・種類・大会名・勝敗と、記録に付けた大会順位のタグ(優勝・ベスト4…)を出す。
 * 順位のタグは記録に付けたものと同じ配色のまま出す(記録カード・シティリーグ結果と揃える)。
 */
export default function RecapMemorableEventsCard({ period, events }: Props) {
  if (events.length === 0) return null;

  return (
    <RecapCardFrame
      tone="indigo"
      period={period}
      bottom={
        // どう選んだかがカード単体で分かるようにしておく(「いちばん勝った大会」ではない)
        <span style={{ fontSize: 26, color: t.sub }} className="font-bold">
          大会の種類・順位のタグ・勝敗から選んでいます
        </span>
      }
    >
      <div className="flex flex-col" style={{ gap: 28 }}>
        <span style={{ fontSize: 44, lineHeight: 1.35, color: t.fg, opacity: 0.9 }}>
          {periodPossessive(period)}の
          <span style={{ color: t.accent }} className="font-black">
            思い出の大会
          </span>
        </span>

        <div className="flex flex-col">
          {events.map((event, index) => (
            <div
              key={event.record_id}
              className="flex flex-col"
              style={{
                gap: 14,
                paddingTop: ROW_PADDING,
                paddingBottom: index === events.length - 1 ? 0 : ROW_PADDING,
                borderTop: `2px solid ${t.rule}`,
              }}
            >
              <div className="flex items-center" style={{ gap: 16 }}>
                <TypeIcon event={event} />
                {/* 会場(店舗名)が分かればそれを、無ければ種類の名前を添える。種類はアイコンでも分かり、
                    ジムバトルなどは大会名が種類の名前そのものなので、会場の方が思い出す手がかりになる */}
                <span
                  style={{ fontSize: 28, color: t.sub }}
                  className="min-w-0 truncate font-bold tabular-nums"
                >
                  {[eventDateLabel(event.event_date), event.venue_label || event.type_label]
                    .filter(Boolean)
                    .join(" ・ ")}
                </span>
              </div>

              <span
                style={{
                  fontSize: titleFontSize(event.title),
                  lineHeight: 1.2,
                  letterSpacing: "-0.02em",
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
                className="font-black"
              >
                {event.title}
              </span>

              <div className="flex items-center justify-between" style={{ gap: 24 }}>
                <span
                  style={{ fontSize: 68, lineHeight: 1, letterSpacing: "-0.03em" }}
                  className="whitespace-nowrap font-black tabular-nums"
                >
                  <span style={{ color: t.accent }}>{event.wins}</span>
                  <ResultUnit>勝</ResultUnit>
                  {event.losses}
                  <ResultUnit>敗</ResultUnit>
                  {event.draws > 0 && (
                    <>
                      {event.draws}
                      <ResultUnit>分</ResultUnit>
                    </>
                  )}
                </span>

                {event.placement && (
                  <span
                    style={{
                      fontSize: 34,
                      lineHeight: 1,
                      padding: "16px 30px",
                      borderRadius: 999,
                      backgroundColor: event.placement.color || "rgba(255, 255, 255, 0.2)",
                      color: event.placement.color
                        ? tagTextColor(event.placement.color, event.placement.text_color)
                        : t.fg,
                    }}
                    className="shrink-0 whitespace-nowrap font-black"
                  >
                    {event.placement.name}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </RecapCardFrame>
  );
}

// 勝敗の数字に添える「勝」「敗」「分」。数字より小さくして、数字を主役にする
function ResultUnit({ children }: { children: string }) {
  return (
    <span
      style={{ fontSize: 30, letterSpacing: 0, margin: "0 14px 0 6px", color: t.sub }}
      className="font-bold"
    >
      {children}
    </span>
  );
}

/*
 * 種類のアイコン。公式イベントは記録カードと同じ種別アイコン。
 *
 * アイコンは外部 CDN にあり、書き出しはそのままだと CORS で取れず透明になるので、
 * next/image の最適化 API を通して同一オリジンにし、素の <img> で置く(RecapEventStampCard と同じ)。
 */
function TypeIcon({ event }: { event: YearMemorableEventType }) {
  if (event.icon_url) {
    // 元画像は 180px 角。書き出しは @2x なので、元の大きさのまま取る
    const { props } = getImageProps({
      src: event.icon_url,
      alt: "",
      width: 180,
      height: 180,
    });

    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={props.src}
        alt=""
        width={TYPE_ICON_SIZE}
        height={TYPE_ICON_SIZE}
        loading="eager"
        decoding="async"
        style={{ width: TYPE_ICON_SIZE, height: TYPE_ICON_SIZE }}
        className="shrink-0 object-contain"
      />
    );
  }

  return (
    <span
      style={{
        width: TYPE_ICON_SIZE,
        height: TYPE_ICON_SIZE,
        borderRadius: 10,
        backgroundColor: "rgba(255, 255, 255, 0.16)",
        color: t.fg,
      }}
      className="flex shrink-0 items-center justify-center"
    >
      {event.type_label === "Tonamel" ? (
        <LuGlobe size={26} aria-hidden />
      ) : (
        <LuFlag size={26} aria-hidden />
      )}
    </span>
  );
}
