import Link from "next/link";

import { LuChevronRight } from "react-icons/lu";

import CityleagueHubHeader from "@app/components/organisms/Cityleague/CityleagueHubHeader";

import {
  CityleagueUpcomingDateGroup,
  cityleagueUpcomingDateAnchor,
  cityleagueUpcomingListDescription,
  cityleagueUpcomingShortDate,
} from "@app/utils/cityleagueUpcomingList";

type Props = {
  groups: CityleagueUpcomingDateGroup[];
};

/*
 * 開催予定のシティリーグの一覧(/cityleague_results/upcoming)。
 *
 * 結果がまだ載っていない大会の個別ページ(開催情報)への入口。これが無いと、開催前の個別ページへ
 * 行く道がサイトマップしか無い。全ページのフッターからここへ 1 回で来られるので、開催前の個別ページは
 * どのページからも 2 回で届く。
 *
 * 中身はサーバで描く。行は大会ごとに 1 つのリンクで、開催日ごとに区切る(先頭の索引から日付へ飛べる)。
 */
export default function TemplateCityleagueUpcomingList({ groups }: Props) {
  const count = groups.reduce((sum, group) => sum + group.rows.length, 0);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8">
      <CityleagueHubHeader
        backHref="/cityleague_results"
        backLabel="シティリーグ結果"
        eyebrow="SCHEDULE"
        title="開催予定のシティリーグ"
        subtitle={cityleagueUpcomingListDescription(groups)}
        count={count}
        countLabel="開催予定のシティリーグ"
      />

      {groups.length > 0 ? (
        <>
          {/* 日付の索引。数十日ぶん並ぶので、目的の日へ飛べるようにする */}
          <nav aria-label="開催日から選ぶ" className="flex flex-wrap gap-1.5">
            {groups.map((group) => (
              <a
                key={group.dateParam}
                href={`#${cityleagueUpcomingDateAnchor(group.dateParam)}`}
                className="rounded-full border border-default-200 bg-content1 px-2.5 py-1 font-bold text-tiny text-default-600 hover:bg-default-100"
              >
                {cityleagueUpcomingShortDate(group.dateParam, group.dateText)}
                <span className="pl-1 font-normal text-default-400">{group.rows.length}</span>
              </a>
            ))}
          </nav>

          {groups.map((group) => (
            // scroll-mt: 固定ヘッダーのぶん、飛んだ先の見出しが隠れないようにする
            <section
              key={group.dateParam}
              id={cityleagueUpcomingDateAnchor(group.dateParam)}
              className="flex scroll-mt-20 flex-col gap-1.5 lg:scroll-mt-32"
            >
              <h2 className="px-0.5 font-bold text-small text-default-700">
                {group.dateText}
                <span className="pl-1.5 font-normal text-tiny text-default-400">
                  {group.rows.length}大会
                </span>
              </h2>

              <ul className="flex flex-col divide-y divide-default-100 overflow-hidden rounded-2xl border border-default-100 bg-content1">
                {group.rows.map((row) => (
                  <li key={row.id}>
                    <Link
                      href={`/cityleague_results/${row.id}`}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-default-50"
                    >
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate font-bold text-small">{row.shopName}</span>
                        <span className="text-tiny text-default-400">{row.detail}</span>
                      </span>
                      <LuChevronRight className="shrink-0 text-default-300" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <p className="rounded-2xl border border-default-100 bg-content1 px-4 py-6 text-center text-small text-default-500">
          現在、発表されている開催予定はありません。
        </p>
      )}

      <Link
        href="/cityleague_results"
        className="group inline-flex items-center gap-1 self-start font-bold text-small text-primary hover:underline"
      >
        これまでのシティリーグ結果を見る
        <LuChevronRight className="shrink-0 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </div>
  );
}
