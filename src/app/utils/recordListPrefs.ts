/*
 * 記録一覧(/records)の選択中タブ(すべて/公式イベント/Tonamel/自由形式)の保存先と値の検証。
 *
 * 以前は sessionStorage に持ち、マウント後に読んで切り替えていた。サーバは storage を読めないので
 * サーバ描画は常に「すべて」で描かれ、別のタブを選んでいた人はハイドレーション後に一覧が
 * 切り替わって見えていた。サーバで1ページ目を取って HTML に載せるようにすると、どのタブの
 * 1ページ目を取るかをサーバが知る必要もある。cookie なら records/page.tsx が読める
 * (デッキ一覧の deckListPrefs と同じ考え方)。
 *
 * ここはサーバ・クライアント両方から import するので、ブラウザ専用の処理は置かない
 * (document.cookie の読み書きは utils/recordsSelectedTab)。
 */

// 以前の sessionStorage と同じく、ブラウザを閉じたら「すべて」に戻したいのでセッション cookie
export const RECORDS_SELECTED_TAB_COOKIE = "recordsSelectedTab";

export type RecordsTab = "all" | "official" | "tonamel" | "unofficial";

export const RECORDS_TABS: readonly RecordsTab[] = ["all", "official", "tonamel", "unofficial"];

// タブの文字。タブ本体(templates/Records)と骨格(RecordListPageSkeleton)で共有する
export const RECORDS_TAB_TITLES: Record<RecordsTab, string> = {
  all: "すべて",
  official: "公式イベント",
  tonamel: "Tonamel",
  unofficial: "自由形式",
};

// cookie の値は誰でも書き換えられるので、既知の値以外は無視する
export function parseRecordsTab(value: string | null | undefined): RecordsTab | null {
  return (RECORDS_TABS as readonly string[]).includes(value ?? "") ? (value as RecordsTab) : null;
}

// タブ → 一覧 API の event_type。「すべて」は絞り込みなし(空文字)
export function recordsTabToEventType(tab: RecordsTab): string {
  return tab === "all" ? "" : tab;
}

/*
 * 前に開いたときの一覧の形。骨格(RecordListPageSkeleton)を実体に合わせるために覚えておく。
 *
 * 一覧へのリンクは下部ナビにあり、多くのページで骨格まで先読みされる。そのたびに上流へ
 * 問い合わせないよう、サーバでは取らずに、表示した側が cookie に残した値を使う
 * (デッキ一覧の DECK_LIST_SHAPE_COOKIE と同じ)。絞り込み中の一覧は覚えない。
 */
export const RECORD_LIST_SHAPE_COOKIE = "recordListShape";
export const RECORD_LIST_SHAPE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// 覚えておく枚数。デスクトップの2列でも、最初の画面に収まらない枚数があれば足りる
export const RECORD_LIST_SHAPE_LIMIT = 10;

export type RecordCardShape = {
  // 種別。カードの4番目の行(会場か、種別の札か)が変わる
  type: Exclude<RecordsTab, "all">;
  // 前のカードと月が変わるか。変わると、カードの前に月の見出しが入る
  startsMonth: boolean;
};

// タブごとに、先頭から順のカードの形。空配列は0件、null は分からない
export type RecordListShape = Record<RecordsTab, RecordCardShape[] | null>;

export const UNKNOWN_RECORD_LIST_SHAPE: RecordListShape = {
  all: null,
  official: null,
  tonamel: null,
  unofficial: null,
};

/*
 * RECORDS_TABS の順に「.」でつなぐ。例: "OotU.-.-.e"
 *   o/t/u … 公式イベント/Tonamel/自由形式のカード1枚。大文字は、前に月の見出しが入る
 *   e     … 0件   - … 分からない
 */
const CARD_LETTERS: Record<RecordCardShape["type"], string> = {
  official: "o",
  tonamel: "t",
  unofficial: "u",
};
const SHAPE_PART_PATTERN = new RegExp(`^(-|e|[OTU][otuOTU]{0,${RECORD_LIST_SHAPE_LIMIT - 1}})$`);

function parseShapePart(part: string): RecordCardShape[] | null {
  if (part === "-") return null;
  if (part === "e") return [];

  return [...part].map((letter) => {
    const lower = letter.toLowerCase();
    return {
      type: lower === "o" ? "official" : lower === "t" ? "tonamel" : "unofficial",
      startsMonth: letter !== lower,
    };
  });
}

export function parseRecordListShape(value: string | null | undefined): RecordListShape {
  const parts = (value ?? "").split(".");
  // cookie の値は誰でも書き換えられるので、形の合わない値は丸ごと捨てる
  if (parts.length !== RECORDS_TABS.length || !parts.every((part) => SHAPE_PART_PATTERN.test(part))) {
    return UNKNOWN_RECORD_LIST_SHAPE;
  }

  const [all, official, tonamel, unofficial] = parts.map(parseShapePart);
  return { all, official, tonamel, unofficial };
}

export function formatRecordListShape(shape: RecordListShape): string {
  return RECORDS_TABS.map((tab) => {
    const cards = shape[tab];
    if (cards === null) return "-";
    if (cards.length === 0) return "e";
    return cards
      .slice(0, RECORD_LIST_SHAPE_LIMIT)
      .map(({ type, startsMonth }) =>
        startsMonth ? CARD_LETTERS[type].toUpperCase() : CARD_LETTERS[type],
      )
      .join("");
  }).join(".");
}
