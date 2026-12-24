/*
 * 開催月・シーズン・環境・大型大会のページの骨格を実体に合わせるための手がかり。
 *
 * 題の長さ(折り返しの行数)や、開催日ごとの大会数(見出しで区切った一覧の形)はページごとに違う。
 * これらのページへのリンクを持つ画面は分かっているので、押されたときに覚えておき、loading.tsx が読む。
 *
 * 見た目を寄せるためだけの手がかりなので、永続化はしない(画面を開いているあいだだけ)。
 * 読み込み直した直後は何も覚えていないので、サーバが取ったものを使う(CityleagueSkeletonHintProvider)。
 */
export type CityleagueHubHint = {
  // シーズン名・環境名・大会名。開催月は URL で決まるので持たない
  title?: string;
  // 期間の補足行
  subtitle?: string;
  count?: number;
  // 先頭から骨格に収まるぶんの、開催日と大会数(新しい日から)
  days?: CityleagueDayCount[];
  // 大型大会のリーグ区分ごとの、大会(1日目・2日目)の数
  leagueDays?: number[];
  // 大型大会の要約文
  description?: string;
};

export type CityleagueDayCount = [dateParam: string, count: number];

// 骨格に並べる会場の行数。縦に長い画面でも、画面の下まで埋まるだけ取る
export const CITYLEAGUE_HUB_SKELETON_ROWS = 16;

/*
 * 大会を束ねる単位(開催月・シーズン・環境)ごとに、開催日と大会数を並べる。
 * 骨格に出るぶんだけあればよいので、行数が足りたところで切る。
 */
export function leadingCityleagueDays(
  refs: { dateParam: string }[],
  keyOf: (dateParam: string) => string | undefined,
): Map<string, CityleagueDayCount[]> {
  const counts = new Map<string, number>();
  for (const { dateParam } of refs) {
    counts.set(dateParam, (counts.get(dateParam) ?? 0) + 1);
  }

  const daysByKey = new Map<string, CityleagueDayCount[]>();
  for (const day of [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]))) {
    const key = keyOf(day[0]);
    if (key === undefined) continue;

    const days = daysByKey.get(key) ?? [];
    const rows = days.reduce((total, [, count]) => total + count, 0);
    if (rows < CITYLEAGUE_HUB_SKELETON_ROWS) days.push(day);
    daysByKey.set(key, days);
  }

  return daysByKey;
}

// 1つの開催月・シーズン・環境ぶんの手がかり。refs はそこに含まれる大会
export function summarizeCityleagueHub(refs: { dateParam: string }[]): CityleagueHubHint {
  return { count: refs.length, days: leadingCityleagueDays(refs, () => "").get("") };
}

const hintByHref = new Map<string, CityleagueHubHint>();

// 先に覚えたことは、新しく分かったことで上書きする(分からない項目は残す)
export function rememberCityleagueHub(href: string, hint: CityleagueHubHint): void {
  if (typeof window === "undefined") return;

  hintByHref.set(href, { ...hintByHref.get(href), ...hint });
}

export function cityleagueHubSkeletonHint(href: string | null): CityleagueHubHint {
  return hintByHref.get(href ?? "") ?? {};
}
