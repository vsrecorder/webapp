import Link from "next/link";

import { LuCalendar, LuChevronRight } from "react-icons/lu";

import { formatMonthKey } from "@app/utils/cityleagueDate";

/*
 * 開催日ページの末尾に置く、開催月のページへのリンク。同じ月の他の開催日へ横に辿れるようにする。
 * 行き先は開催日だけで決まるので、骨格(dates/[date]/loading.tsx)もこの実物を出す。
 */
export default function CityleagueMonthLink({ monthKey }: { monthKey: string }) {
  return (
    <Link
      href={`/cityleague_results/months/${monthKey}`}
      className="flex items-center justify-between gap-2 rounded-2xl border border-default-100 bg-content1 px-3 py-3 hover:bg-default-50"
    >
      <span className="flex items-center gap-2 font-bold text-small">
        <LuCalendar className="text-primary" />
        {formatMonthKey(monthKey)}のシティリーグ結果
      </span>
      <LuChevronRight className="shrink-0 text-default-300" />
    </Link>
  );
}
