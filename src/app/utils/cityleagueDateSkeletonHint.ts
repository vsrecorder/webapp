import { parseDateParam } from "@app/utils/cityleagueDate";
import {
  CityleagueLeagueCount,
  countEventsByLeagueTitle,
  leagueTitleToLeagueType,
} from "@app/utils/cityleagueLeagueCount";
import { cityleagueLeagueTitle } from "@app/utils/cityleagueRank";

/*
 * 開催日ページの骨格を実体に合わせるための手がかり。
 *
 * 日によって、開催のあったリーグも大会数も違い、タブの数・文字とカードの枚数が変わる。大会名・店舗名・
 * 環境名が長い大会は、カードの見出しが折り返して高くなる。開催日へのリンクを持つ画面はどれも
 * 分かっているので、押されたときに覚えておき、loading.tsx が読む。
 *
 * 見た目を寄せるためだけの手がかりなので、永続化はしない(画面を開いているあいだだけ)。
 * 読み込み直した直後は何も覚えていないので、サーバが取ったものを使う(CityleagueSkeletonHintProvider)。
 */
export type CityleagueDateHint = {
  // リーグごとの大会数(タブの並び)
  counts: CityleagueLeagueCount[];
  // 先頭のタブの、先頭から数枚のカード
  leads: CityleagueDateLead[];
};

export type CityleagueDateLead = CityleagueDateLabel & {
  shopName?: string;
  prefecture?: string;
};

// その日の大会に共通すること。分からなければ undefined
export type CityleagueDateLabel = {
  // 大会名(「シティリーグ2027 シーズン2」)
  title?: string;
  environment?: string;
};

// 骨格に並べるカードの枚数。1画面に収まるのは2枚まで
export const CITYLEAGUE_DATE_SKELETON_CARDS = 2;

/*
 * ブラウザへ渡すための、詰めた形。開催日の索引には 800 日ほど並ぶので、
 * リーグ名と、大会名・環境名は1日ごとに持たせない。
 */
export type PackedCityleagueDates = {
  labels: CityleagueDateLabel[];
  days: Record<
    string,
    [
      // league_type 1・2・3 の順の大会数
      counts: number[],
      // labels の何番目か
      label: number,
      leads: PackedLead[],
    ]
  >;
};

type PackedLead = [shopName?: string, prefecture?: string];

const LEAGUE_TYPES = [1, 2, 3];

type DateRef = {
  dateParam: string;
  leagueType: number;
  shopName?: string;
  prefecture?: string;
};

function toLeagueCounts(counts: number[]): CityleagueLeagueCount[] {
  return countEventsByLeagueTitle(
    counts.flatMap((count, index) =>
      Array.from({ length: count }, () => ({
        league_title: cityleagueLeagueTitle(LEAGUE_TYPES[index]),
      })),
    ),
  );
}

// refs は、同じ日・同じリーグの中が開催日ページのカードと同じ並びのもの(getAllCityleagueEventRefs)
export function packCityleagueDates(
  refs: DateRef[],
  labelOf?: (dateParam: string) => CityleagueDateLabel,
): PackedCityleagueDates {
  const byDate = new Map<string, DateRef[]>();
  for (const ref of refs) {
    const list = byDate.get(ref.dateParam);
    if (list) list.push(ref);
    else byDate.set(ref.dateParam, [ref]);
  }

  const labels: CityleagueDateLabel[] = [];
  const days: PackedCityleagueDates["days"] = {};

  for (const [dateParam, refsOfDate] of byDate) {
    const counts = LEAGUE_TYPES.map(
      (type) => refsOfDate.filter((ref) => ref.leagueType === type).length,
    );
    // 最初に開いているのは、先頭のタブ
    const firstLeague = toLeagueCounts(counts)[0];
    const firstLeagueType = firstLeague && leagueTitleToLeagueType(firstLeague.leagueTitle);
    const leads = refsOfDate
      .filter((ref) => ref.leagueType === firstLeagueType)
      .slice(0, CITYLEAGUE_DATE_SKELETON_CARDS)
      .map(({ shopName, prefecture }) => [shopName, prefecture] satisfies PackedLead);

    const { title, environment } = labelOf?.(dateParam) ?? {};
    let label = labels.findIndex((l) => l.title === title && l.environment === environment);
    if (label === -1) label = labels.push({ title, environment }) - 1;

    days[dateParam] = [counts, label, leads];
  }

  return { labels, days };
}

export function unpackCityleagueDate(
  packed: PackedCityleagueDates,
  dateParam: string,
): CityleagueDateHint | undefined {
  const day = packed.days[dateParam];
  if (!day) return undefined;

  const [counts, label, leads] = day;
  return {
    counts: toLeagueCounts(counts),
    leads: leads.map(([shopName, prefecture]) => ({
      ...packed.labels[label],
      shopName,
      prefecture,
    })),
  };
}

const hintByDate = new Map<string, CityleagueDateHint>();

export function rememberCityleagueDate(dateParam: string, hint: CityleagueDateHint): void {
  if (typeof window === "undefined" || hint.counts.length === 0) return;

  hintByDate.set(dateParam, hint);
}

// 押したリンクが開催日ページへのものなら、その日のことを覚える
export function rememberCityleagueDateLink(
  href: string | null | undefined,
  packed: PackedCityleagueDates,
): void {
  const dateParam = parseDateParam(
    /^\/cityleague_results\/dates\/([^/?#]+)$/.exec(href ?? "")?.[1] ?? "",
  );
  const hint = dateParam && unpackCityleagueDate(packed, dateParam);
  if (hint) rememberCityleagueDate(dateParam, hint);
}

// 覚えていなければ undefined(骨格は、件数の分からない形で描く)
export function cityleagueDateSkeletonHint(dateParam: string): CityleagueDateHint | undefined {
  return hintByDate.get(dateParam);
}
