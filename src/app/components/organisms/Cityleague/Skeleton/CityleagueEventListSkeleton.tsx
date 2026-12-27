import { Skeleton } from "@heroui/react";

import { LuChevronRight } from "react-icons/lu";

import PulseBar from "@app/components/atoms/PulseBar";
import TextSkeleton from "@app/components/atoms/TextSkeleton";
import CityleagueHubHeaderSkeleton, {
  CityleagueHubHeaderSkeletonProps,
} from "@app/components/organisms/Cityleague/Skeleton/CityleagueHubHeaderSkeleton";

import { CITYLEAGUE_HUB_SKELETON_ROWS, CityleagueDayCount } from "@app/utils/cityleagueHubSkeletonHint";
import { formatJSTDate } from "@app/utils/date";
import { cityleagueTermHasWinners } from "@app/utils/deckArchetype";

type Props = {
  // 見出し。シェアのボタンはどの個別ページにもある
  header: Omit<CityleagueHubHeaderSkeletonProps, "withShare">;
  /*
   * 先頭からの開催日と大会数。一覧などから来て分かっているときに渡す。
   * 渡さなければ、4件ずつの4日ぶんを並べる
   */
  days?: CityleagueDayCount[];
};

const UNKNOWN_DAYS = 4;
const UNKNOWN_ROWS_PER_DAY = 4;

// 開催日ごとの見出しの日付が分からないとき、場所を取るための文字
const DATE_SIZER = "0000年00月00日";

/*
 * 骨格に並べる日。最後の日は、行数が足りるところで切る(大会が 60 件の日もある)。
 * 見出しの件数は、切る前の実際の数を出す。
 */
function toGroups(days: CityleagueDayCount[] | undefined) {
  if (!days) {
    return Array.from({ length: UNKNOWN_DAYS }, () => ({
      dateParam: undefined,
      count: undefined,
      rows: UNKNOWN_ROWS_PER_DAY,
    }));
  }

  return days.map(([dateParam, count], index) => {
    const before = days.slice(0, index).reduce((total, [, n]) => total + n, 0);
    return {
      dateParam,
      count,
      rows: Math.min(count, CITYLEAGUE_HUB_SKELETON_ROWS - before),
    };
  });
}

/*
 * シーズン／環境／開催月の詳細ページ（CityleagueHubHeader + CityleagueEventLinkList）の
 * ローディング中に表示するスケルトン。一覧は開催日ごとにグルーピングされるため、
 * 見出し＋店舗行のまとまりを数グループぶん並べて実ページの見た目に寄せる。
 *
 * 見出しの行は、幅によってリンクの文言が変わる(375px 未満では「この日の」を省く)ので、
 * 実体(CityleagueEventLinkList)と同じ文字・同じ折り返しの指定で組む。
 * 店舗の行は、行ごとに実体と同じ高さの枠を取ってからバーを入れる(390px 幅の実測):
 * py-2.5 + 店舗名(text-small 20px) + gap-0.5 + 都道府県/リーグ(text-tiny 16px)
 * + gap-0.5 + 優勝(text-tiny 16px)、区切り線込みで 77px。
 * 優勝の行は、分類の付くシーズン(2027 シーズン以降)のまとめにだけ付く(cityleagueTermHasWinners)。
 * 先頭の開催日(期間でいちばん新しい日)で見分け、付かない期間では 59px のままにする。
 * 開催日が分からないとき(手がかりが届く前)は、よく開かれる新しい期間に合わせて取っておく
 */
export default function CityleagueEventListSkeleton({ header, days }: Props) {
  const latestDate = days?.[0]?.[0];
  const withWinner = latestDate ? cityleagueTermHasWinners(latestDate) : true;

  return (
    // data-nosnippet: 寸法合わせの文字(「0000年00月00日」)を、検索結果の説明文に拾わせない
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8" data-nosnippet>
      <CityleagueHubHeaderSkeleton {...header} withShare />

      {/* CityleagueEventLinkList 相当（開催日ごとのグループ） */}
      <div className="flex flex-col gap-5">
        {toGroups(days).map(({ dateParam, count, rows }, groupIndex) => (
          <section key={groupIndex} className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-0.5">
              <div className="font-bold text-small text-default-700 whitespace-nowrap">
                {dateParam ? (
                  formatJSTDate(`${dateParam}T00:00:00+09:00`)
                ) : (
                  <TextSkeleton>{DATE_SIZER}</TextSkeleton>
                )}
              </div>
              <span className="text-tiny text-default-400 whitespace-nowrap">
                {count ?? <PulseBar className="h-3 w-3" />}件
              </span>
              <span className="ml-auto flex items-center gap-0.5 text-tiny font-bold text-primary whitespace-nowrap">
                <span>
                  <span className="max-[374px]:hidden">この日の</span>結果をまとめて見る
                </span>
                <LuChevronRight />
              </span>
            </div>

            <ul className="flex flex-col divide-y divide-default-100 overflow-hidden rounded-2xl border border-default-100 bg-content1">
              {Array.from({ length: rows }).map((_, rowIndex) => (
                <li
                  key={rowIndex}
                  className="flex items-center justify-between gap-2 px-3 py-2.5"
                >
                  {/* 店舗名 / 都道府県・リーグ区分 / 優勝 */}
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex h-5 items-center">
                      <Skeleton className="h-4 w-44 rounded-md" />
                    </span>
                    <span className="flex h-4 items-center">
                      <Skeleton className="h-3 w-28 rounded-md" />
                    </span>
                    {withWinner && (
                      <span className="flex h-4 items-center">
                        <Skeleton className="h-3 w-48 rounded-md" />
                      </span>
                    )}
                  </span>

                  {/* 詳細ページへのシェブロン */}
                  <LuChevronRight className="shrink-0 text-default-300" />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
