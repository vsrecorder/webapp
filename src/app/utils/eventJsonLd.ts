import { OfficialEventType } from "@app/types/official_event";
import { isZeroDate, toJSTDate, toJSTDateString } from "@app/utils/date";

/*
 * 大会ページ(シティリーグの個別・大型大会)に載せる Event の構造化データ。
 *
 * Search Console の「イベント」のレポートで指摘された点(2026-12-28)を、ここでまとめて守る。
 *
 *   - Event の中に Event を入れ子にしない。以前は superEvent に名前だけの Event を入れていたが、
 *     Google はそれを独立したイベントとして数え、「location がありません」「startDate がありません」
 *     (重大な問題)として 256 件を無効にしていた。上位の大会はパンくずと名前で伝わっている。
 *   - 時刻が分からない日時を「0 時ちょうど」で書かない(Google は日付だけの形を勧めている)。
 *     上流は時刻の分からない値を開催日の 0:00 で返すので、そのまま書くと 0 時開始のイベントになる。
 *   - endDate・image・organizer を書く(どれも推奨項目)。
 *   - organizer には url も書く。無いと「項目『url』がありません(organizer に含まれる)」の指摘が出る
 *     (重大ではない問題)。シティリーグは開催店舗のサイトで、登録の無い店舗(半分強)は書かない
 *     (utils/cityleagueShop の cityleagueEventOrganizerUrl)。その大会には指摘が残るが、直し漏れではない。
 *
 * offers(参加費・申込先)と performer(出演者)は書かない。参加費と申込期間は手元のデータに無く、
 * 大会に出演者はいない。推奨項目は、不正確な値で埋めるより欠けているほうがよい(Google の指針)。
 *
 * ここには取得を伴わない純粋な関数だけを置く。
 */

type DateValue = Date | string | null | undefined;

// 大型大会(チャンピオンズリーグ・PJCS)の主催者。公式イベントのデータでは店舗 0 番がこの名前
export const POKEMON_ORGANIZER: EventOrganizer = {
  name: "株式会社ポケモン",
  url: "https://www.pokemon-card.com/",
};

/*
 * 主催が株式会社ポケモンの大会か(大型大会のページ用)。公式イベント情報が1件も引けなければ false。
 *
 * 店舗が主催するイベントは shop_id に店舗の番号が入る。大型大会は 0 番(shops の「株式会社ポケモン」)。
 */
export function isHostedByPokemon(
  events: (Pick<OfficialEventType, "shop_id"> | undefined)[],
): boolean {
  const found = events.filter((event) => !!event);

  return found.length > 0 && found.every((event) => event.shop_id === 0);
}

export type EventOrganizer = {
  name: string;
  url?: string;
};

export type EventPlace = {
  name: string;
  // 都道府県。分からなければ省く
  region?: string;
  streetAddress?: string;
};

export type EventJsonLdInput = {
  name: string;
  description: string;
  url: string;
  startDate: string;
  endDate: string;
  // 画像(OGP 画像)の URL。配信元が無い環境では null
  image?: string | null;
  place?: EventPlace;
  organizer?: EventOrganizer;
  // 定員。分からなければ省く
  capacity?: number;
};

/*
 * 時刻まで分かっている日時を、JST のオフセット付き("2026-12-27T10:00:00+09:00")で返す。
 * 未設定・読めない値・JST の 0 時ちょうど(上流が「時刻なし」を表す値)は undefined。
 */
export function eventDateTime(value: DateValue): string | undefined {
  if (value == null || isZeroDate(value)) return undefined;
  if (Number.isNaN(new Date(value).getTime())) return undefined;

  // toJSTDate は JST の壁時計を UTC として持つ値を返すので、ISO 文字列の先頭がそのまま JST の日時になる
  const wallClock = toJSTDate(value).toISOString().slice(0, 19);
  if (wallClock.endsWith("T00:00:00")) return undefined;

  return `${wallClock}+09:00`;
}

// 開始日時。時刻が分からなければ、開催日("YYYY-MM-DD")だけを返す
export function eventStartDate(startedAt: DateValue, date: Date | string): string {
  return eventDateTime(startedAt) ?? toJSTDateString(date);
}

/*
 * 終了日時。終了時刻が分かっていて開始より後ならその日時を、そうでなければ終了日だけを返す。
 *
 * シティリーグは終了時刻が入っていない(上流は開催日の 0:00 を返す)ので、ほとんどが日付だけになる。
 */
export function eventEndDate(endedAt: DateValue, startedAt: DateValue, date: Date | string): string {
  const end = eventDateTime(endedAt);
  const start = eventDateTime(startedAt);

  if (end && (!start || end > start)) return end;

  return toJSTDateString(date);
}

export function buildEventJsonLd(input: EventJsonLdInput) {
  const { place, organizer } = input;

  return {
    "@type": "Event",
    name: input.name,
    description: input.description,
    startDate: input.startDate,
    endDate: input.endDate,
    // 開催済みの大会も EventScheduled のまま(中止・延期のときだけ変える値。終わったことは日付で伝わる)
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    url: input.url,
    ...(input.image && { image: [input.image] }),
    ...(input.capacity && input.capacity > 0 && { maximumAttendeeCapacity: input.capacity }),
    ...(place?.name && {
      location: {
        "@type": "Place",
        name: place.name,
        address: {
          "@type": "PostalAddress",
          addressCountry: "JP",
          ...(place.region && { addressRegion: place.region }),
          ...(place.streetAddress && { streetAddress: place.streetAddress }),
        },
      },
    }),
    ...(organizer?.name && {
      organizer: {
        "@type": "Organization",
        name: organizer.name,
        ...(organizer.url && { url: organizer.url }),
      },
    }),
  };
}
