import { Result } from "@app/types/cityleague_result";
import { OfficialEventType } from "@app/types/official_event";
import { formatJSTDateWithWeekday, toJSTDateString } from "@app/utils/date";

/*
 * シティリーグ結果(個別)の情報カードに出す中身。実体と骨格で共有する
 * (components/organisms/Cityleague/CityleagueResultEventCard)。
 */
export type CityleagueDetailEvent = Pick<
  OfficialEventType,
  "title" | "shop_name" | "league_title" | "prefecture_name" | "environment_title"
> & {
  // 開催日の表示(「2026年12月20日(日)」)
  dateText: string;
};

// 情報カードと順位ごとの節が見る、入賞1件ぶんの項目
export type CityleagueDetailEntry = Pick<Result, "rank" | "player_name" | "deck_code">;

export function toCityleagueDetailEvent(
  event: Omit<CityleagueDetailEvent, "dateText"> & { date: Date },
): CityleagueDetailEvent {
  return {
    title: event.title,
    shop_name: event.shop_name,
    league_title: event.league_title,
    prefecture_name: event.prefecture_name,
    environment_title: event.environment_title,
    dateText: formatJSTDateWithWeekday(event.date),
  };
}

export function countDeckCodes(results: CityleagueDetailEntry[]): number {
  return results.filter((result) => !!result.deck_code).length;
}

export function findWinner(results: CityleagueDetailEntry[]): CityleagueDetailEntry | undefined {
  return results.find((result) => result.rank === 1);
}

// 検索結果から直接開かれたとき、何のページなのかを冒頭の1文で伝える。
// 会場・日付・優勝者・件数が入るためページごとに内容が変わり、
// 入賞者名の羅列しか無かった本文の薄さも補える。
export function cityleagueResultSummary(
  event: CityleagueDetailEvent,
  results: CityleagueDetailEntry[],
  deckNameOf: (deckCode: string) => string,
): string {
  const winner = findWinner(results);
  const winnerDeckName = winner ? deckNameOf(winner.deck_code) : "";

  return (
    `${event.dateText}に${event.prefecture_name}の${event.shop_name}で開催された` +
    `${event.title}（${event.league_title}リーグ / 環境『${event.environment_title}』）の結果です。` +
    (winner
      ? `優勝は${winner.player_name}選手${winnerDeckName ? `（${winnerDeckName}）` : ""}。`
      : "") +
    `入賞${results.length}名のうち、${countDeckCodes(results)}名のデッキコードを掲載しています。`
  );
}

// 題名に入れる開催日(「12/12」)。読めない値は空文字
function titleMonthDay(date: Date | string): string {
  if (Number.isNaN(new Date(date).getTime())) return "";

  const [, month, day] = toJSTDateString(date).split("-");

  return `${Number(month)}/${Number(day)}`;
}

/*
 * シティリーグ結果(個別)のタブの題名(検索結果の見出しにもなる)。
 *
 * 優勝デッキの呼び名が分かれば、大会名のすぐ後ろに置く。検索する人の言葉は
 * 「シティリーグ 優勝 (デッキ名)」の形が多く、検索結果では題名の後ろが切られるため
 * (以前は店舗名の後ろに「結果・優勝デッキ」と書くだけで、何のデッキが勝ったかが題名に無かった)。
 * 呼び名は説明文・本文と同じ決め方(分類の名前、無ければ主なポケモン)。
 * 呼びようがない(デッキコード未掲載・内訳が取れない)ときは、大会名・開催日・店舗名の形にする。
 *
 * 開催日は店舗名の前に月日だけ置く(年は大会名のシーズンで分かる)。同じ店舗は 1 シーズンに何度も
 * 開くので、日付が無いと、優勝デッキまで同じ回は題名がまったく同じになる(2027 シーズン2 では
 * 371 大会のうち 284 が同じ店舗の別の回で、28 は題名まで同じだった。2026-12-27)。
 */
export function cityleagueResultTitle(
  // 開催日は API の応答では文字列で届く(型は Date)。どちらでも読む
  event: Pick<OfficialEventType, "title" | "shop_name" | "prefecture_name"> & { date: Date | string },
  winnerDeckName: string | undefined,
): string {
  const monthDay = titleMonthDay(event.date);
  const place = `${monthDay ? `${monthDay} ` : ""}${event.shop_name}(${event.prefecture_name})`;

  if (winnerDeckName) {
    return `${event.title} 優勝は${winnerDeckName}｜${place} 結果・入賞デッキ`;
  }

  return `${event.title} ${place} 結果・優勝デッキ`;
}

/*
 * 順位ごとの節の見出しに添える、デッキの呼び名。優勝の節にだけ出す(ほかの順位は空文字)。
 *
 * 見出しが「🥇 優勝」だけだと、何のデッキが勝ったかが見出しに載らない。準優勝より下は
 * 人数が増えて 1 行に収まらないので、見出しには載せない(冒頭の「順位ごとのデッキ」に全部ある)。
 * 呼びようのないデッキ(空文字)は省く。
 */
export function rankHeadingDeckName(
  section: { key: string; results: Pick<CityleagueDetailEntry, "deck_code">[] },
  deckNameOf: (deckCode: string) => string,
): string {
  if (section.key !== "1") return "";

  return section.results
    .map((result) => deckNameOf(result.deck_code))
    .filter((name) => name !== "")
    .join(" / ");
}
