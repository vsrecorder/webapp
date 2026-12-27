import type { ReactNode } from "react";

import Link from "next/link";

import { LuChevronRight } from "react-icons/lu";

import PulseBar from "@app/components/atoms/PulseBar";
import { formatCityleagueWinner } from "@app/components/organisms/Cityleague/CityleagueEventLinkList";
import CityleagueEventLinkMemory from "@app/components/organisms/Cityleague/CityleagueEventLinkMemory";

import { CityleagueWinnerType } from "@app/types/cityleague_result";
import { formatEventDate, getLatestCityleagueEvents } from "@app/utils/cityleague";
import { packCityleagueEvents } from "@app/utils/cityleagueResultSkeletonHint";
import { getCityleagueWinners } from "@app/utils/cityleagueWinner";

/*
 * トップ(未ログインのランディング)に並べる、最近のシティリーグ結果。
 *
 * トップは検索からの着地がいちばん多いページ(2026-11-29〜12-27 で 176 件)なのに、大会結果へは
 * 機能紹介の「シティリーグ結果を見る」とフッターからしか行けず、個別の大会ページへのリンクが
 * 1 本も無かった。本文にも「何のデッキが勝ったか」が無い。直近の大会を優勝デッキつきで並べ、
 * 開いた人にも検索エンジンにも、いま載っている結果が見えるようにする。
 *
 * 件数は少なくする。ここは登録を勧めるページで、結果の一覧は /cityleague_results にある。
 * 2 列(lg 以上)でも端が揃う偶数にしている。
 */
const LIMIT = 6;

// 見出しと枠。読み込み中の形(Fallback)と共有して、差し替わっても位置が動かないようにする
function Frame({ children, inert }: { children: ReactNode; inert?: boolean }) {
  return (
    <section className="flex flex-col gap-4" inert={inert}>
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="text-xs lg:text-sm font-bold text-primary uppercase tracking-widest">
          LATEST RESULTS
        </span>
        <h2 className="text-2xl lg:text-4xl font-black">最近のシティリーグ結果</h2>
        <p className="pt-1 text-sm lg:text-base text-default-500 leading-relaxed">
          全国のシティリーグの優勝デッキと入賞デッキを、
          <br className="sm:hidden" />
          店舗ごとに掲載しています。
        </p>
      </div>

      <div className="mx-auto flex w-full max-w-2xl lg:max-w-4xl flex-col gap-4 pt-2 lg:pt-4">
        {children}

        <Link
          href="/cityleague_results"
          className="group mx-auto inline-flex items-center gap-1 font-bold text-sm lg:text-base text-primary hover:underline"
        >
          シティリーグ結果をもっと見る
          <LuChevronRight className="shrink-0 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </section>
  );
}

const LIST_CLASS = "grid grid-cols-1 lg:grid-cols-2 gap-2 lg:gap-3";
const ROW_CLASS =
  "flex items-center justify-between gap-2 rounded-2xl border border-default-100 bg-content1 px-3 py-2.5";
const TEXT_CLASS = "flex min-w-0 flex-col gap-0.5";

export default async function CityleagueHomeLatestSection() {
  // トップは結果が無くても成り立つので、取れなければ節ごと出さない(getJson は障害時に例外を投げる)
  const events = await getLatestCityleagueEvents(LIMIT).catch(() => []);

  if (events.length === 0) return null;

  // 各行に添える優勝デッキ。取れなくても行は出す
  const winners: Record<number, CityleagueWinnerType> = await getCityleagueWinners(events).catch(
    () => ({}),
  );

  return (
    <Frame>
      {/* 押した大会の店舗名などを、個別ページの読み込み中の形へ引き継ぐ */}
      <CityleagueEventLinkMemory events={packCityleagueEvents(events)}>
        <ul className={LIST_CLASS}>
          {events.map((event) => (
            <li key={event.id} className="min-w-0">
              <Link href={`/cityleague_results/${event.id}`} className={`${ROW_CLASS} hover:bg-default-50`}>
                <span className={TEXT_CLASS}>
                  <span className="truncate font-bold text-small">{event.shop_name}</span>
                  <span className="truncate text-tiny text-default-400">
                    {formatEventDate(event.date)} / {event.league_title}リーグ /{" "}
                    {event.prefecture_name}
                  </span>
                  {/* 優勝の行は、取れなかったときも高さを残す(読み込み中の形と同じ 3 行のまま) */}
                  <span className="truncate text-tiny text-default-500">
                    {winners[event.id] ? (
                      <>優勝：{formatCityleagueWinner(winners[event.id])}</>
                    ) : (
                      "\u00a0"
                    )}
                  </span>
                </span>
                <LuChevronRight className="shrink-0 text-default-300" />
              </Link>
            </li>
          ))}
        </ul>
      </CityleagueEventLinkMemory>
    </Frame>
  );
}

// 取得待ちの間に置く形。見出し・リンクは実物、行は同じ文字サイズの行に棒を置く(高さが実物と揃う)
export function CityleagueHomeLatestSectionFallback() {
  return (
    <Frame inert>
      <ul className={LIST_CLASS}>
        {Array.from({ length: LIMIT }, (_, index) => (
          <li key={index} className={ROW_CLASS}>
            <span className={TEXT_CLASS}>
              <span className="text-small">
                <PulseBar className="h-3.5 w-44 max-w-full" />
              </span>
              <span className="text-tiny">
                <PulseBar className="h-3 w-52 max-w-full" />
              </span>
              <span className="text-tiny">
                <PulseBar className="h-3 w-48 max-w-full" />
              </span>
            </span>
            <LuChevronRight className="shrink-0 text-default-200" />
          </li>
        ))}
      </ul>
    </Frame>
  );
}
