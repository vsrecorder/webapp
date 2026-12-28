import { CityleagueWinnerType } from "@app/types/cityleague_result";
import { OfficialEventType } from "@app/types/official_event";
import { cityleagueLeagueTitle } from "@app/utils/cityleagueRank";
import { DateWinnerDeck } from "@app/utils/cityleagueDateShare";
import { formatJSTDate, formatJSTYearMonth, toJSTDateString } from "@app/utils/date";
import { isDeckArchetypeSeason } from "@app/utils/deckArchetype";

/*
 * 店舗(会場)ごとのシティリーグ結果(/cityleague_results/shops と /cityleague_results/shops/[shopId])の
 * 数え方と文面。取得を伴わない純粋な関数だけを置く(取得は utils/cityleagueShopServer)。
 *
 * 店舗ごとのページは、その店舗で開かれた大会の結果を 1 か所で見られるようにするもの。店舗や主催者が
 * 「うちの大会の結果」として案内できる行き先が、これまでは無かった(大会ごとの個別ページか、
 * 全国の大会が並ぶ開催日・開催月のページしか無い)。
 */

// 店舗の索引
export const CITYLEAGUE_SHOPS_PATH = "/cityleague_results/shops";
export const CITYLEAGUE_SHOPS_TITLE = "店舗から探す";

// 店舗ごとのページ
export function cityleagueShopPath(shopId: number): string {
  return `${CITYLEAGUE_SHOPS_PATH}/${shopId}`;
}

// GET /api/v1beta/cityleague_results/shops の1件。結果のあるシティリーグを開催した店舗(会場)
export type CityleagueShopApiType = {
  shop_id: number;
  // 店舗マスタの今の店舗名。店舗マスタに無い店舗(listed が false)は、いちばん新しい大会での表記
  shop_name: string;
  // 分からなければ 0・「不明」
  prefecture_id: number;
  prefecture_name: string;
  // 都道府県より後ろの住所。無ければ空文字
  address: string;
  // 店舗のサイト。無ければ空文字
  url: string;
  // いちばん新しい大会に付いていた店舗名(開催当時の表記。移転・改称で shop_name と違うことがある)
  event_shop_name: string;
  // いちばん新しい大会の住所(都道府県から始まる、開催当時の表記)。店舗の外の会場で開いたときや
  // 移転したときは店舗の住所と違う。この項目を返さない版の API では undefined
  event_address?: string;
  // 公式サイトの店舗一覧に今も載っている店舗か
  listed: boolean;
  // 結果が登録されている大会の数
  event_count: number;
  first_date: string;
  last_date: string;
};

/*
 * 画面で使う店舗。API の店舗を toCityleagueShop で読み替えたもの。
 *
 * ページは「その店舗で開かれた大会」の一覧なので、店舗マスタの今の値が大会の開かれた場所と
 * 食い違うときは、大会の側に合わせる(shop_name・address の意味は API と同じだが、値が変わりうる)。
 */
export type CityleagueShopType = CityleagueShopApiType & {
  // いちばん新しい大会の会場の住所(都道府県から)。店舗の所在地と違うときだけ入る(同じなら空文字)。
  // 店舗の外の会場(ホールなど)で開いた・店舗が移転した、のどちらか
  venue_address: string;
  // 公式サイトの店舗一覧にいま載っている名前と所在地。大会での表記と名前も住所も違う店舗だけ
  // (移転して改称した・店舗の番号が別の店に付け替わった)。このとき shop_name・address は大会の表記
  current: { name: string; address: string } | null;
};

export type CityleagueShopsResponseType = {
  count: number;
  shops: CityleagueShopApiType[];
};

// 店舗で開催された大会1件と、その優勝者(1位)
export type CityleagueShopEventType = {
  official_event_id: number;
  cityleague_schedule_id: string;
  league_type: number;
  date: string;
  // 1位の行が無い大会・名前の取り込みが遅れている選手は空文字
  player_name: string;
  deck_code: string;
};

export type CityleagueShopDetailResponseType = {
  shop: CityleagueShopApiType;
  count: number;
  events: CityleagueShopEventType[];
};

// URL の [shopId]。1 以上の整数(先頭の 0・符号・小数は受け付けない)。それ以外は null
export function parseShopIdParam(value: string): number | null {
  return /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null;
}

// 前後と途中の空白(全角を含む)を1つの半角空白にそろえる。表記の比較と表示に使う
function normalizeSpaces(text: string): string {
  return text.replace(/[\s\u3000]+/g, " ").trim();
}

// 画面に出す店舗名
export function cityleagueShopDisplayName(shop: Pick<CityleagueShopType, "shop_name">): string {
  return normalizeSpaces(shop.shop_name);
}

// 都道府県より後ろの住所(都道府県ごとの一覧で、見出しの都道府県を繰り返さないときに使う)
export function cityleagueShopLocalAddress(shop: Pick<CityleagueShopType, "address">): string {
  return normalizeSpaces(shop.address);
}

// 都道府県から始まる住所。住所が無ければ都道府県だけ、都道府県も分からなければ空文字
export function cityleagueShopAddress(
  shop: Pick<CityleagueShopType, "prefecture_id" | "prefecture_name" | "address">,
): string {
  const prefecture = shop.prefecture_id > 0 ? shop.prefecture_name : "";

  return `${prefecture}${normalizeSpaces(shop.address)}`;
}

/*
 * 大会での表記(開催当時の店舗名)。今の店舗名と違うときだけ返す。
 *
 * 結果の一覧や個別ページは大会の側の表記で店舗名を出しているので、そちらから来た人が
 * 「同じ店か」を確かめられるように、店舗のページに添える。空白の入り方だけの違いは同じとみなす。
 */
export function cityleagueShopEventName(
  shop: Pick<CityleagueShopType, "shop_name" | "event_shop_name">,
): string | null {
  const eventName = normalizeSpaces(shop.event_shop_name);
  if (!eventName) return null;

  const strip = (text: string) => text.replace(/\s/g, "");

  return strip(eventName) === strip(normalizeSpaces(shop.shop_name)) ? null : eventName;
}

// 住所を比べるための形。全角半角・空白・ハイフンの字の違い(「－」「−」「-」)は同じとみなす
function addressKey(address: string): string {
  return address
    .normalize("NFKC")
    .replace(/[\s\u3000]/g, "")
    .replace(/[\u2010-\u2015\u2212\uFF0D]/g, "-");
}

/*
 * API の店舗を、画面で使う形に読み替える。
 *
 * 店舗マスタ(公式サイトの店舗一覧の今の値)と、いちばん新しい大会での表記を比べる。
 *
 * - 名前も住所も違う: 移転して改称したか、店舗の番号が別の店に付け替わった。大会が開かれたのは
 *   大会の表記の側なので、名前・所在地を大会の表記にし、今の名前と所在地は current に控える。
 *   店舗のサイトは今の店舗のものなので出さない
 *   (例: 大会はすべて「TSUTAYA JR尼崎駅前店」、店舗マスタは「TSUTAYA 阪急伊丹駅前店」)
 * - 住所だけ違う: 店舗の外の会場で開いたか、店舗が移転した。所在地は店舗の今の住所のまま、
 *   大会の会場を venue_address に入れる
 * - 名前だけ違う: 表記の違いか改称。今の名前のまま(大会での表記は cityleagueShopEventName で添える)
 *
 * 公式サイトの店舗一覧から外れた店舗(listed が false)は、API が大会の表記で埋めてあるので比べない。
 */
export function toCityleagueShop(raw: CityleagueShopApiType): CityleagueShopType {
  const shop: CityleagueShopType = { ...raw, venue_address: "", current: null };

  const eventAddress = normalizeSpaces(raw.event_address ?? "");
  if (!raw.listed || !eventAddress) return shop;

  const masterAddress = cityleagueShopAddress(raw);
  if (addressKey(eventAddress) === addressKey(masterAddress)) return shop;

  const eventName = cityleagueShopEventName(raw);
  const prefecture = raw.prefecture_id > 0 ? raw.prefecture_name : "";
  const moved =
    eventName !== null &&
    normalizeSpaces(raw.address) !== "" &&
    prefecture !== "" &&
    eventAddress.startsWith(prefecture);

  if (!moved) return { ...shop, venue_address: eventAddress };

  return {
    ...shop,
    shop_name: eventName,
    address: eventAddress.slice(prefecture.length).trim(),
    url: "",
    current: { name: normalizeSpaces(raw.shop_name), address: masterAddress },
  };
}

// 店舗のサイトの URL。http(s) で始まり、URL として読めるものだけ返す(それ以外は null)
export function cityleagueShopSiteUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;

  try {
    return new URL(trimmed).href;
  } catch {
    return null;
  }
}

// 行き先がホスト名から分からない、短縮 URL のホスト
const SHORTENED_URL_HOSTS = new Set(["t.co", "bit.ly"]);

// 店舗名を比べるための形。全角半角・空白の入り方の違いは同じとみなす
function shopNameKey(name: string): string {
  return name.normalize("NFKC").replace(/[\s\u3000]/g, "");
}

/*
 * 大会の構造化データ(Event の organizer.url)に載せる、開催店舗のサイトの URL。載せられなければ undefined。
 *
 * Search Console は organizer に url が無いと「項目『url』がありません」(重大ではない問題)を出す。
 * 店舗のサイトは店舗マスタ(公式サイトの店舗一覧の今の値)にしか無いので、大会の店舗と同じ店だと
 * 言えるときだけ載せる。推奨項目は、違う店の URL で埋めるより欠けているほうがよい。
 *
 * - 店舗のサイトが登録されていない店舗(半分強)は載せない。警告は残るが、ページは有効のまま
 * - 大会での店舗名か住所の、どちらかが店舗マスタと同じなら同じ店とみなす(改称しただけ・店舗の外の
 *   会場で開いただけ、のときも載せる)。名前も住所も違う大会は、移転・改称の前か、店舗の番号が
 *   別の店に付け替わる前の大会なので載せない
 * - 短縮 URL は行き先が分からないので載せない
 *
 * shops は toCityleagueShop を通したもの(いちばん新しい大会と名前も住所も違う店舗は url が空)。
 */
export function cityleagueEventOrganizerUrl(
  event: Pick<OfficialEventType, "shop_id" | "shop_name" | "address">,
  shops: CityleagueShopType[],
): string | undefined {
  if (!(event.shop_id > 0)) return undefined;

  const shop = shops.find((candidate) => candidate.shop_id === event.shop_id);
  if (!shop) return undefined;

  const siteUrl = cityleagueShopSiteUrl(shop.url);
  if (!siteUrl || SHORTENED_URL_HOSTS.has(new URL(siteUrl).hostname)) return undefined;

  const sameName = shopNameKey(event.shop_name ?? "") === shopNameKey(shop.shop_name);
  const sameAddress =
    addressKey(event.address ?? "") === addressKey(cityleagueShopAddress(shop));

  return sameName || sameAddress ? siteUrl : undefined;
}

// リンクの文字に出す、店舗のサイトのホスト名(先頭の www. は落とす)
export function cityleagueShopSiteHost(siteUrl: string): string {
  try {
    return new URL(siteUrl).hostname.replace(/^www\./, "");
  } catch {
    return siteUrl;
  }
}

// 見出し(h1)と、共有・引用に使う 1 行の題名
export function cityleagueShopHeading(shop: Pick<CityleagueShopType, "shop_name">): string {
  return `${cityleagueShopDisplayName(shop)}のシティリーグ結果`;
}

// タブ・検索結果に出す題名。同じ名前の系列店を見分けられるよう、都道府県を添える
export function cityleagueShopTitle(
  shop: Pick<CityleagueShopType, "shop_name" | "prefecture_id" | "prefecture_name">,
): string {
  const prefecture = shop.prefecture_id > 0 ? `（${shop.prefecture_name}）` : "";

  return `${cityleagueShopDisplayName(shop)}${prefecture}のシティリーグ結果・優勝デッキ一覧`;
}

// 索引の見出しへ飛ぶ先の id
export function cityleagueShopPrefectureAnchor(prefectureId: number): string {
  return `pref-${prefectureId}`;
}

export type CityleagueShopPrefectureGroup = {
  prefectureId: number;
  prefectureName: string;
  // 大会の多い順(同数は店舗 ID 順)
  shops: CityleagueShopType[];
  // その都道府県の大会の合計
  eventCount: number;
};

// 都道府県ごとにまとめる。北から南(都道府県の番号順)、都道府県の分からない店舗は最後
export function groupCityleagueShopsByPrefecture(
  shops: CityleagueShopType[],
): CityleagueShopPrefectureGroup[] {
  const groups = new Map<number, CityleagueShopPrefectureGroup>();

  for (const shop of shops) {
    const prefectureId = shop.prefecture_id > 0 ? shop.prefecture_id : 0;
    const group = groups.get(prefectureId) ?? {
      prefectureId,
      prefectureName: prefectureId > 0 ? shop.prefecture_name : "都道府県不明",
      shops: [],
      eventCount: 0,
    };
    group.shops.push(shop);
    group.eventCount += shop.event_count;
    groups.set(prefectureId, group);
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      shops: [...group.shops].sort(
        (a, b) => b.event_count - a.event_count || a.shop_id - b.shop_id,
      ),
    }))
    .sort((a, b) => {
      if (a.prefectureId === 0 || b.prefectureId === 0) return b.prefectureId === 0 ? -1 : 1;

      return a.prefectureId - b.prefectureId;
    });
}

// 同じ都道府県のほかの店舗(大会の多い順)。都道府県の分からない店舗どうしは並べない
export function otherCityleagueShopsInPrefecture(
  shops: CityleagueShopType[],
  shop: Pick<CityleagueShopType, "shop_id" | "prefecture_id">,
  limit: number,
): CityleagueShopType[] {
  if (shop.prefecture_id <= 0) return [];

  return shops
    .filter(
      (other) => other.prefecture_id === shop.prefecture_id && other.shop_id !== shop.shop_id,
    )
    .sort((a, b) => b.event_count - a.event_count || a.shop_id - b.shop_id)
    .slice(0, limit);
}

// リーグを並べる順。結果の一覧のタブ(オープン → シニア → ジュニア)と同じ
const LEAGUE_TYPE_ORDER = [1, 3, 2];

export type CityleagueShopYearGroup = {
  year: number;
  events: CityleagueShopEventType[];
};

export type CityleagueShopSummary = {
  total: number;
  // 開催のあったリーグだけ。オープン → シニア → ジュニア
  leagues: { title: string; count: number }[];
  // 新しい年から。年の中は新しい大会から(渡された並びのまま)
  years: CityleagueShopYearGroup[];
  // "YYYY-MM-DD"。大会が無ければ空文字
  firstDate: string;
  lastDate: string;
};

// 店舗の大会を、リーグごと・年ごとに数える
export function summarizeCityleagueShopEvents(
  events: CityleagueShopEventType[],
): CityleagueShopSummary {
  const leagueCounts = new Map<number, number>();
  const years = new Map<number, CityleagueShopEventType[]>();
  let firstDate = "";
  let lastDate = "";

  for (const event of events) {
    leagueCounts.set(event.league_type, (leagueCounts.get(event.league_type) ?? 0) + 1);

    const dateParam = toJSTDateString(event.date);
    const year = Number(dateParam.slice(0, 4));
    const list = years.get(year) ?? [];
    list.push(event);
    years.set(year, list);

    if (firstDate === "" || dateParam < firstDate) firstDate = dateParam;
    if (lastDate === "" || dateParam > lastDate) lastDate = dateParam;
  }

  const orderOf = (leagueType: number) => {
    const index = LEAGUE_TYPE_ORDER.indexOf(leagueType);
    return index === -1 ? LEAGUE_TYPE_ORDER.length : index;
  };

  return {
    total: events.length,
    leagues: [...leagueCounts.entries()]
      .sort(([a], [b]) => orderOf(a) - orderOf(b) || a - b)
      .map(([leagueType, count]) => ({ title: cityleagueLeagueTitle(leagueType), count }))
      .filter((league) => league.title !== ""),
    years: [...years.entries()]
      .sort(([a], [b]) => b - a)
      .map(([year, list]) => ({ year, events: list })),
    firstDate,
    lastDate,
  };
}

// 「2022年10月〜2026年12月」。同じ月なら 1 つだけ。大会が無ければ空文字
export function cityleagueShopPeriodText(summary: CityleagueShopSummary): string {
  if (!summary.firstDate || !summary.lastDate) return "";

  const first = formatJSTYearMonth(`${summary.firstDate}T00:00:00+09:00`);
  const last = formatJSTYearMonth(`${summary.lastDate}T00:00:00+09:00`);

  return first === last ? first : `${first}〜${last}`;
}

// 「オープンリーグ 120大会 / シニアリーグ 20大会」
export function cityleagueShopLeagueText(summary: CityleagueShopSummary): string {
  return summary.leagues
    .map((league) => `${league.title}リーグ ${league.count.toLocaleString("ja-JP")}大会`)
    .join(" / ");
}

/*
 * 見出しの下の書き出し(説明文にも使う)。どこの店舗の、いつからいつまでの、何大会ぶんかを 1 文で言う。
 * 大会が 1 つだけの店舗では、期間ではなくその開催日を言う。
 */
export function cityleagueShopLead(
  shop: Pick<CityleagueShopType, "shop_name" | "prefecture_id" | "prefecture_name">,
  summary: CityleagueShopSummary,
): string {
  const name = cityleagueShopDisplayName(shop);
  const place = shop.prefecture_id > 0 ? `${shop.prefecture_name}の` : "";
  const count = summary.total.toLocaleString("ja-JP");

  // 「2022年10月から2026年12月までの」。同じ月の中だけなら「2026年12月の」
  const period = cityleagueShopPeriodText(summary);
  const when =
    summary.firstDate === summary.lastDate
      ? `${formatJSTDate(`${summary.lastDate}T00:00:00+09:00`)}の`
      : period.includes("〜")
        ? `${period.replace("〜", "から")}までの`
        : `${period}の`;

  return `${place}${name}で開催されたシティリーグの結果一覧です。${when}${count}大会について、優勝からベスト16までの入賞デッキを大会ごとに掲載しています。`;
}

// 優勝の多いデッキを文にするときに並べる数
const SHOP_WINNER_DECKS_IN_SENTENCE = 3;

/*
 * 「デッキの種類が分かる直近の◯大会では、優勝が多いのはドラパルトex（4回）、…です。」
 *
 * デッキの種類(バトラボの分類)が付くのは 2027 シーズン以降の大会だけなので、何大会ぶんの話かを添える。
 * 1 店舗あたりの大会は少ないので、2 回以上優勝したデッキだけを挙げる(1 回ずつが並んでも
 * 「多い」とは言えない)。そういうデッキが無ければ言わない。
 */
export function cityleagueShopWinnerDecksSentence(
  decks: DateWinnerDeck[],
  classifiedEvents: number,
): string {
  const repeated = decks.filter((deck) => deck.wins >= 2);
  if (repeated.length === 0) return "";

  const listed = repeated
    .slice(0, SHOP_WINNER_DECKS_IN_SENTENCE)
    .map((deck) => `${deck.name}（${deck.wins}回）`)
    .join("、");

  return `デッキの種類が分かる直近の${classifiedEvents}大会では、優勝が多いのは${listed}です。`;
}

// 説明文(meta description)。書き出しに、優勝の多いデッキの文を足す
export function cityleagueShopDescription(
  shop: Pick<CityleagueShopType, "shop_name" | "prefecture_id" | "prefecture_name">,
  summary: CityleagueShopSummary,
  decks: DateWinnerDeck[],
  classifiedEvents: number,
): string {
  return `${cityleagueShopLead(shop, summary)}${cityleagueShopWinnerDecksSentence(decks, classifiedEvents)}`;
}

// 索引の説明文
export function cityleagueShopsDescription(shops: CityleagueShopType[]): string {
  const prefectures = new Set(
    shops.filter((shop) => shop.prefecture_id > 0).map((shop) => shop.prefecture_id),
  ).size;
  const scale =
    shops.length > 0
      ? `${prefectures}都道府県・${shops.length.toLocaleString("ja-JP")}の店舗と会場について、`
      : "";

  return `シティリーグの結果を、開催された店舗・会場ごとに探せます。${scale}これまでに開催された大会と、優勝からベスト16までの入賞デッキを掲載しています。`;
}

// デッキの種類(バトラボの分類)を引く大会。2027 シーズン以降で、優勝デッキのコードがあるもの
export function classifiedCityleagueShopEvents(
  events: CityleagueShopEventType[],
): CityleagueShopEventType[] {
  return events.filter(
    (event) => isDeckArchetypeSeason(event.cityleague_schedule_id) && !!event.deck_code,
  );
}

/*
 * 大会の行に添える優勝者。デッキの呼び名は、分類が取れた大会にだけ付く(それより前のシーズンと、
 * 分類の取れなかった大会は選手名だけ)。選手名も呼び名も無い大会は載せない。
 */
export function cityleagueShopWinners(
  events: CityleagueShopEventType[],
  deckNames: Record<string, string>,
): Record<number, CityleagueWinnerType> {
  const winners: Record<number, CityleagueWinnerType> = {};

  for (const event of events) {
    const deckName =
      (isDeckArchetypeSeason(event.cityleague_schedule_id) && deckNames[event.deck_code]) || "";
    if (!event.player_name && !deckName) continue;

    winners[event.official_event_id] = { playerName: event.player_name, deckName };
  }

  return winners;
}
