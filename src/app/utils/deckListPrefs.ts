import type { DeckCardView } from "@app/components/organisms/Deck/DeckCard";

/*
 * デッキ一覧の表示設定(表示モード・タブ・並び順)の保存先と、その値の検証。
 *
 * どちらも cookie に持つ。以前は localStorage / sessionStorage だったが、サーバは
 * それらを読めないため、サーバ描画は常に既定(ギャラリー・利用中)の形で描かれ、
 * リスト表示やアーカイブ済みタブを使う人はハイドレーション後に一覧が組み替わって見えていた
 * (サーバで1ページ目を載せるようにしてから、実カードごと形が変わるので目立つ)。
 * cookie なら decks/(index)/page.tsx と loading.tsx が読めて、最初から同じ形で描ける。
 *
 * ここはサーバ・クライアント両方から import するので、ブラウザ専用の処理は置かない
 * (document.cookie の読み書きは utils/clientCookie)。
 */

// 表示モード(リスト/ギャラリー)。1年保つ
export const DECK_LIST_VIEW_COOKIE = "deckListView";
export const DECK_LIST_VIEW_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// 選択中タブ(利用中/アーカイブ済み)。以前の sessionStorage と同じく、ブラウザを閉じたら
// 利用中に戻したいのでセッション cookie(有効期限なし)
export const DECKS_SELECTED_TAB_COOKIE = "decksSelectedTab";

export type DecksTab = "inuse" | "archived";

/*
 * 並び順。1年保つ(表示の好み。よく使うデッキを上に出したい人は、開くたびに選び直したくない)。
 * URL には持たない(絞り込みの条件と違い、その場かぎりの探し物ではなく一覧の見え方の設定)。
 * 値は上流(GET /api/v1beta/decks)の sort と同じ。空文字は登録が新しい順(既定)で、cookie は消す。
 */
export const DECK_LIST_SORT_COOKIE = "deckListSort";
export const DECK_LIST_SORT_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export type DeckListSort = "" | "recent" | "matches";

/*
 * 並び順の選択肢(シートに出す順)。
 *   label … シートの選択肢の名前   short … 一覧の上のボタンに出す短い名前
 *   note … シートの説明。文節ごとに分けて持つ(幅の狭い画面で、語の途中ではなく文節の切れ目で折るため)
 * 利用中の一覧では、どの並びでもお気に入りのデッキが先頭に出る(上流が先頭のページの先頭に置く)。
 */
export const DECK_LIST_SORT_OPTIONS: ReadonlyArray<{
  value: DeckListSort;
  label: string;
  short: string;
  note: readonly string[];
}> = [
  {
    value: "",
    label: "登録が新しい順",
    short: "登録順",
    note: ["あとから登録した", "デッキほど", "上に並びます"],
  },
  {
    value: "recent",
    label: "最近使った順",
    short: "最近使った順",
    note: ["記録で使った日が新しい", "デッキほど", "上に並びます"],
  },
  {
    value: "matches",
    label: "対戦数が多い順",
    short: "対戦数順",
    note: ["対戦数が多い", "デッキほど", "上に並びます"],
  },
];

// cookie の値は誰でも書き換えられるので、既知の値以外は既定(登録が新しい順)にする
export function parseDeckListSort(value: string | null | undefined): DeckListSort {
  return value === "recent" || value === "matches" ? value : "";
}

// 一覧の上のボタンに出す短い名前
export function deckListSortShortLabel(sort: DeckListSort): string {
  return DECK_LIST_SORT_OPTIONS.find((option) => option.value === sort)?.short ?? DECK_LIST_SORT_OPTIONS[0].short;
}

// cookie の値は誰でも書き換えられるので、既知の値以外は無視する
export function parseDeckListView(value: string | null | undefined): DeckCardView | null {
  return value === "list" || value === "gallery" ? value : null;
}

export function parseDecksTab(value: string | null | undefined): DecksTab | null {
  return value === "inuse" || value === "archived" ? value : null;
}

// "a=1; b=2" 形式(document.cookie や Cookie ヘッダー)から名前で値を取り出す。無ければ null
export function readCookieValue(
  cookieHeader: string | null | undefined,
  name: string,
): string | null {
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;

    if (part.slice(0, eq).trim() !== name) continue;

    try {
      return decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      return null;
    }
  }

  return null;
}

/*
 * 前に開いたときの一覧の形。骨格(DeckListPageSkeleton)を実体に合わせるために覚えておく。
 *
 * 一覧へのリンクは下部ナビにあり、多くのページで骨格まで先読みされる。そのたびに上流へ
 * 問い合わせないよう、サーバでは取らずに、表示した側が cookie に残した値を使う。
 * 別の端末で増減した直後などは古いが、骨格の形が合わないだけで、中身は必ず取り直す。
 */
export const DECK_LIST_SHAPE_COOKIE = "deckListShape";
export const DECK_LIST_SHAPE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// 覚えておく枚数。どの表示でも最初の画面に収まらない枚数があれば足りる
export const DECK_LIST_SHAPE_LIMIT = 10;

export type DeckListShape = {
  // 先頭から順に、デッキコードがあるか(無いとギャラリー表示の画像が出ない)。空配列は0件、
  // null は分からない
  inuse: boolean[] | null;
  archived: boolean[] | null;
  // アーカイブ済みのデッキが1件でもあるか。並びは分からなくても、有無だけ分かることがある
  // (利用中が0件のときの確認)。利用中もアーカイブ済みも0件だと、状態切替のバーが出ない
  hasArchived: boolean | null;
};

/*
 * 「利用中.アーカイブ済み」の形で持つ。例: "101.-"
 *   0/1 の並び … 1枚ずつ、デッキコードがあるか   e … 0件   - … 分からない
 *   +         … (アーカイブ済みだけ)1件以上あるが、並びは分からない
 */
const SHAPE_PATTERN = new RegExp(
  `^(-|e|[01]{1,${DECK_LIST_SHAPE_LIMIT}})\\.(-|e|\\+|[01]{1,${DECK_LIST_SHAPE_LIMIT}})$`,
);

function parseShapePart(part: string): boolean[] | null {
  if (part === "-" || part === "+") return null;
  return part === "e" ? [] : [...part].map((c) => c === "1");
}

export function parseDeckListShape(value: string | null | undefined): DeckListShape {
  const matched = SHAPE_PATTERN.exec(value ?? "");
  if (!matched) return { inuse: null, archived: null, hasArchived: null };

  const archived = parseShapePart(matched[2]);
  return {
    inuse: parseShapePart(matched[1]),
    archived,
    hasArchived: matched[2] === "+" ? true : archived && archived.length > 0,
  };
}

function formatShapePart(part: boolean[] | null, unknown: string): string {
  if (part === null) return unknown;
  if (part.length === 0) return "e";
  return part
    .slice(0, DECK_LIST_SHAPE_LIMIT)
    .map((hasCode) => (hasCode ? "1" : "0"))
    .join("");
}

export function formatDeckListShape(shape: DeckListShape): string {
  const inuse = formatShapePart(shape.inuse, "-");
  const archived = formatShapePart(shape.archived, shape.hasArchived ? "+" : "-");
  return `${inuse}.${archived}`;
}
