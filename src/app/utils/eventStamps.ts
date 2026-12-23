import { UserStatType } from "@app/types/user_stat";
import type { RecapPeriod } from "@app/utils/recapPeriod";
import {
  getEventIconUrl,
  getEventTypeName,
} from "@app/components/organisms/Record/officialEventHelpers";

/*
 * バトルレポートの「大会スタンプ」カード(RecapEventStampCard)の中身を組み立てる。
 *
 * 1大会＝1スタンプとして、参加した大会を種類ごとの行に並べる。行は回数ではなく
 * 舞台の格の順(大型大会 → シティリーグ → トレーナーズリーグ → ジムバトル → …)に置く。
 * 回数順にすると、ほとんどの人で先頭がジムバトルになり、シティリーグ1回の重みが埋もれる
 * (きずなの「ジムバトル100回より、シティリーグの3回のほうが託したと言える」と同じ考え方)。
 *
 * 上流は公式イベントを (種別, タイトル) の組で数えて返すだけで、どの種類に入るかは
 * ここで決める。判定は記録カードのアイコン・種別名と同じ関数(officialEventHelpers)に任せ、
 * 同じイベントが画面によって別の種類に見えないようにする。
 */

export type EventStampKind =
  | "pjcs"
  | "championsleague"
  | "scramble"
  | "city"
  | "trainers"
  | "megawinter"
  | "gym"
  | "organizer"
  | "official_other"
  | "tonamel"
  | "unofficial"
  // 行数の上限を超えたぶんをまとめた行
  | "rest";

export type EventStampRow = {
  kind: EventStampKind;
  label: string;
  count: number;
  // 金の★スタンプにする(大型大会・シティリーグ)
  star: boolean;
  // 公式イベントのアイコン(外部 CDN の URL)。Tonamel・自由形式・まとめ行は持たない
  iconUrl: string | null;
};

// 格の順。並びはこの配列の順で、先頭ほど上に置く
const KIND_ORDER: EventStampKind[] = [
  "pjcs",
  "championsleague",
  "scramble",
  "city",
  "trainers",
  "megawinter",
  "gym",
  "organizer",
  "official_other",
  "tonamel",
  "unofficial",
];

export const STAR_KINDS: ReadonlySet<EventStampKind> = new Set([
  "pjcs",
  "championsleague",
  "scramble",
  "city",
]);

/*
 * getEventTypeName の返す名前 → 種類。
 *
 * 「大型大会」(type 1 のうち CL・PJCS・スクランブルバトル以外)は載せない(→ その他)。
 * type 1 は大会だけの種別ではなく、ステップアップ教室・体験会・入門バトル・30th CELEBRATION EVENT・
 * ジャッジ募集なども入っている(本番の type 1 を 2025-06〜2026-11 で確認)。★を付けると
 * 教室が大型大会として目立ってしまう。
 */
const TYPE_NAME_TO_KIND: Record<string, EventStampKind> = {
  PJCS: "pjcs",
  チャンピオンズリーグ: "championsleague",
  スクランブルバトル: "scramble",
  シティリーグ: "city",
  トレーナーズリーグ: "trainers",
  MEGAウインターリーグ: "megawinter",
  ジムバトル: "gym",
  公認自主: "organizer",
};

/*
 * 大型大会の名前を含むが、本戦ではないもの。
 *
 * type 1 には「チャンピオンズリーグ2026 福岡 サイドイベント」「〜 ティーチング」「〜 4連勝チャレンジ」
 * 「『チャンピオンズリーグ2027横浜』ジャッジ稼働」「ジャッジセミナーinスクランブルバトル愛知」
 * 「ポケモンジャパンチャンピオンシップス2026 ボランティアジャッジ募集」のように、大会名を含む
 * 付帯イベントが並ぶ。getEventTypeName は大会名の有無だけで決めるので、ここで★から外す。
 */
const NOT_MAIN_EVENT =
  /サイドイベント|ティーチング|チャレンジ|ジャッジ|募集|セミナー|カンファレンス|研修|テスト/;
export const MAIN_EVENT_KINDS: ReadonlySet<EventStampKind> = new Set([
  "pjcs",
  "championsleague",
  "scramble",
]);

/*
 * 開催地で数える種類。
 *
 * チャンピオンズリーグ・PJCS は1つの開催地の中で、マスターの「Day2」「本戦」「1日目予選/2日目予選」、
 * シニア・ジュニアの「1日目大会/2日目大会」のように公式イベントが分かれている。2日目に進んで
 * 両方を記録すると2回に数えられてしまうが、1人がその開催地に出るのは1回なので、開催地で数える。
 * スクランブルバトルのソロ/トリオは日も中身も別の大会なので、分けて数える(ここには入れない)。
 */
const VENUE_COUNTED_KINDS: ReadonlySet<EventStampKind> = new Set([
  "pjcs",
  "championsleague",
]);

// 大会名から開催地までを取り出す。リーグ区分(マスターリーグ…)より後ろ(Day2・本戦・日付の注記)を落とす。
// 「チャンピオンズリーグ2026 愛知 Dec. シニアリーグ 1日目大会【…】」→「チャンピオンズリーグ2026 愛知 Dec.」
export function eventVenueKey(title: string): string {
  return title
    .replace(/【.*?】/g, "")
    .split(/(?:マスター|シニア|ジュニア|オープン)リーグ/)[0]
    .replace(/[\s\u3000]+/g, " ")
    .trim();
}

// 公式イベント1つの種類(大型大会の本戦でない付帯イベントは「その他」)と、種別の名前。
// 年のレポートの「思い出の大会」(utils/yearHighlights)も、同じ判定で格を決める
export function stampKind(event: { type_id: number; title: string }): {
  kind: EventStampKind;
  typeName: string;
} {
  const typeName = getEventTypeName(event);
  const kind = TYPE_NAME_TO_KIND[typeName];
  if (!kind) return { kind: "official_other", typeName };
  if (MAIN_EVENT_KINDS.has(kind) && NOT_MAIN_EVENT.test(event.title)) {
    return { kind: "official_other", typeName };
  }
  return { kind, typeName };
}

const KIND_LABEL: Partial<Record<EventStampKind, string>> = {
  organizer: "公認自主イベント",
  official_other: "その他の公式イベント",
  tonamel: "Tonamel",
  unofficial: "自由形式",
};

// 「その他の公式イベント」は中身がまちまち(教室・争奪戦など)なので、
// 個別のアイコンではなく汎用のアイコンにする
const GENERIC_ICON_URL = getEventIconUrl({ type_id: 0, title: "" });

/*
 * その期間の戦績から、スタンプの行を組み立てる。
 *
 * 上流が内訳を返さない(古い)ときは null。参加した大会が1つも無ければ空配列。
 * 内訳の合計が official_event_count に足りない(取り込み前のイベントなど)ときは、
 * 足りないぶんを「その他の公式イベント」に入れて、合計を戦績の数字と食い違わせない。
 */
export function buildEventStampRows(stat: UserStatType): EventStampRow[] | null {
  const types = stat.official_event_types;
  if (!types) return null;

  const rows = new Map<EventStampKind, EventStampRow>();
  const add = (kind: EventStampKind, count: number, iconUrl: string | null) => {
    if (count <= 0) return;
    const row = rows.get(kind);
    if (row) {
      row.count += count;
      return;
    }
    rows.set(kind, {
      kind,
      label: KIND_LABEL[kind] ?? "",
      count,
      star: STAR_KINDS.has(kind),
      iconUrl,
    });
  };

  // 開催地で数える種類の、出た開催地
  const venues = new Map<EventStampKind, Set<string>>();

  // 内訳の合計(official_event_count との差を出すため、開催地でまとめる前の件数で数える)
  let officialTotal = 0;
  for (const type of types) {
    const event = { type_id: type.type_id, title: type.title };
    const { kind, typeName } = stampKind(event);
    const iconUrl = kind === "official_other" ? GENERIC_ICON_URL : getEventIconUrl(event);

    officialTotal += type.count;
    if (VENUE_COUNTED_KINDS.has(kind)) {
      const seen = venues.get(kind) ?? new Set<string>();
      seen.add(eventVenueKey(type.title));
      venues.set(kind, seen);
      // 回数は最後に開催地の数で置き換える。ここでは行だけ作る
      if (!rows.has(kind)) add(kind, 1, iconUrl);
    } else {
      add(kind, type.count, iconUrl);
    }
    // 種類の名前は種別名そのもの(シティリーグ…)。その他系は KIND_LABEL で決まっている
    const row = rows.get(kind);
    if (row && !row.label) row.label = typeName;
  }
  for (const [kind, seen] of venues) {
    const row = rows.get(kind);
    if (row) row.count = seen.size;
  }

  add("official_other", stat.official_event_count - officialTotal, GENERIC_ICON_URL);
  add("tonamel", stat.tonamel_event_count, null);
  add("unofficial", stat.unofficial_event_count, null);

  return KIND_ORDER.flatMap((kind) => {
    const row = rows.get(kind);
    return row ? [row] : [];
  });
}

/*
 * バトルレポートに大会スタンプのカードを出すときの行。出さないときは null。
 *
 * 環境別と月別のレポートに出す。どの舞台に何回立ったかが、その期間のふりかえりになる。
 * 週は出られる大会が数回で、1枚にする意味が薄いので出さない。
 * 上流が内訳を返さない(古い)ときと、大会に1つも出ていないときも出さない。
 */
export function eventStampsForReport(
  stat: UserStatType,
  period: RecapPeriod,
): EventStampRow[] | null {
  if (period.kind === "week") return null;
  const rows = buildEventStampRows(stat);
  return rows && rows.length > 0 ? limitEventStampRows(rows) : null;
}

// カードに置ける行の数。これを超えたら、残せなかった行を末尾の1行にまとめる
export const MAX_STAMP_ROWS = 6;

/*
 * 行数を上限に収める。
 *
 * 残す行は「★(大型大会・シティリーグ)を必ず残し、あとは回数の多い順」で選ぶ。
 * 格の低い側から機械的にまとめると、いちばん回数の多いジムバトルが「ほか」に
 * 消えることがある(大型大会・シティ・トレーナーズ・MEGA に出ている人)。
 * 残した行は格の順のまま並べ、まとめた行は最後に置く。
 */
export function limitEventStampRows(
  rows: EventStampRow[],
  max: number = MAX_STAMP_ROWS,
): EventStampRow[] {
  if (rows.length <= max) return rows;

  // rows は格の順に並んでいる。同じ回数なら格の高い方を残す(sort は安定)
  const priority = [...rows].sort((a, b) => {
    if (a.star !== b.star) return a.star ? -1 : 1;
    return b.count - a.count;
  });
  const keptKinds = new Set(priority.slice(0, max - 1).map((row) => row.kind));
  const kept = rows.filter((row) => keptKinds.has(row.kind));
  const rest = rows.filter((row) => !keptKinds.has(row.kind));

  return [
    ...kept,
    {
      kind: "rest",
      // 種類名を並べると行に収まらないので数だけ出す
      label: `ほか${rest.length}種類`,
      count: rest.reduce((sum, row) => sum + row.count, 0),
      star: false,
      iconUrl: null,
    },
  ];
}

export function totalEventStamps(rows: EventStampRow[]): number {
  return rows.reduce((sum, row) => sum + row.count, 0);
}

/*
 * スタンプの大きさと並べ方。
 *
 * カードは 1080×1350 の固定寸法なので、回数が多い人ほどスタンプを小さくして収める。
 * 行の高さは「種類名＋スタンプの段」とアイコンの高い方。1つの種類は 2 段までで、
 * それを超える回数は最後を「+N」の札にまとめる(札はスタンプ 2 つぶんの幅を取る)。
 * 大きい順に試し、行の合計の高さが STAMP_ROWS_MAX_HEIGHT に収まる最初の大きさを使う。
 */

// スタンプを並べられる幅。1080 から左右の余白(88×2)・アイコン(72)・
// 間(24×2)・回数の欄(140)を引いたもの
export const STAMP_AREA_WIDTH = 1080 - 88 * 2 - 72 - 24 * 2 - 140;
// 行に置くアイコンの大きさ(行の高さの下限にもなる)
export const STAMP_ROW_ICON = 72;
// 種類名の行の高さ(24px × 行送り 1.3 を切り上げ)と、スタンプの段との間
export const STAMP_ROW_LABEL_HEIGHT = 32;
export const STAMP_ROW_LABEL_GAP = 6;
// 行と行の間
export const STAMP_ROW_GAP = 14;
/*
 * 行を並べる領域の高さの上限。カードの内寸(1350 − 88×2 = 1174)から、上端のラベル(38)、
 * 見出し(環境名が2行に折り返したときで約 240)、見出しとの間と区切り線(32+30)、
 * 下端の注記とサービス表記(139)、上下の最低限の空き(40×2)を引いた残り。
 */
export const STAMP_ROWS_MAX_HEIGHT = 1174 - 38 - 240 - 62 - 139 - 80;

export type StampLayout = {
  size: number;
  gap: number;
  maxLines: number;
  // 1段に並ぶ数
  perLine: number;
};

const LAYOUT_CANDIDATES: Omit<StampLayout, "perLine">[] = [
  { size: 40, gap: 10, maxLines: 2 },
  { size: 32, gap: 8, maxLines: 2 },
  { size: 26, gap: 6, maxLines: 2 },
  // ここまで来たら1段に詰める(6行×1段なら必ず収まる)
  { size: 26, gap: 6, maxLines: 1 },
];

function withPerLine(candidate: Omit<StampLayout, "perLine">): StampLayout {
  return {
    ...candidate,
    perLine: Math.floor(
      (STAMP_AREA_WIDTH + candidate.gap) / (candidate.size + candidate.gap),
    ),
  };
}

function stampLines(count: number, layout: StampLayout): number {
  return Math.min(layout.maxLines, Math.max(1, Math.ceil(count / layout.perLine)));
}

export function stampRowHeight(count: number, layout: StampLayout): number {
  const lines = stampLines(count, layout);
  const stamps = lines * layout.size + (lines - 1) * layout.gap;
  return Math.max(STAMP_ROW_ICON, STAMP_ROW_LABEL_HEIGHT + STAMP_ROW_LABEL_GAP + stamps);
}

export function stampRowsHeight(rows: EventStampRow[], layout: StampLayout): number {
  if (rows.length === 0) return 0;
  return (
    rows.reduce((sum, row) => sum + stampRowHeight(row.count, layout), 0) +
    (rows.length - 1) * STAMP_ROW_GAP
  );
}

export function chooseStampLayout(rows: EventStampRow[]): StampLayout {
  const candidates = LAYOUT_CANDIDATES.map(withPerLine);
  return (
    candidates.find((layout) => stampRowsHeight(rows, layout) <= STAMP_ROWS_MAX_HEIGHT) ??
    candidates[candidates.length - 1]
  );
}

/*
 * 1行に描くスタンプの数と、収まらないぶんの数(「+N」の札)。
 * 札はスタンプ 2 つぶんの幅を取るので、溢れるときは枠から 2 つ引いたぶんだけ描く。
 */
export function stampsToDraw(
  count: number,
  layout: StampLayout,
): { drawn: number; overflow: number } {
  const capacity = layout.perLine * layout.maxLines;
  if (count <= capacity) return { drawn: count, overflow: 0 };

  const drawn = Math.max(0, capacity - 2);
  return { drawn, overflow: count - drawn };
}
