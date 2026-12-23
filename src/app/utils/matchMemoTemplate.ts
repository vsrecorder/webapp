/*
 * 対戦メモの定型の語(SECOND_WEEK_PLAN.md §6.1 のあと、12/22 に運営者の依頼で追加)。
 *
 * 振り返りやすい書き方を「原因の語」と「行の型」の2つで伝える。
 *   - 原因の語(事故・プレミ…)は「／」で区切ってまとめる。語をそろえておくと、記録一覧の
 *     メモの検索や AI 連携の memo_query(1語の部分一致)で漏れなく引ける
 *   - 行の型は「自分の動き：」(自分がしたこと・できなかったこと。12/22 に運営者の依頼で追加)、
 *     「相手の動き：」(相手のデッキで気になったカードや動き)、「次に試すこと：」(次の対戦に持っていくこと)。
 *     この順に並べ、原因の語はそれより上に置く
 *
 * 語は本番の対戦メモ(2026-12-22・238人・3,211件)で多く使われていたものから選んだ。
 * 相手 117人・事故 86人・種切れ 71人・時間切れ 44人・サイド落ち 40人・プレミ 35人。
 * はじめに置いた「相性」は 6人しか使っていなかったので外した。
 *
 * 自由に書いた文はそのまま残す。語の付け外しは「／」と改行で区切られた語だけを見るので、
 * 「事故った」のような文中の語は触らない。
 */

export type MatchMemoChip = {
  // メモに入る語(行の型なら行の頭)
  word: string;
  // ボタンの文言(原因の語はそのまま、行の型は何を書く行かを書く)
  label: string;
  kind: "cause" | "line";
};

// 例文はやめ、もとの呼びかけに戻した(12/22、運営者の指示)。書き方はボタンと案内で伝える
export const MATCH_MEMO_PLACEHOLDER = "対戦のメモを残そう";

/*
 * メモ欄の最初の高さ(行)。原因の語の1行と行の型の3行がそろっても、スクロールせずに見えるように
 * 5行にした(12/22、運営者の依頼。HeroUI の既定は3行)。書くほど伸びるのは今までどおり
 */
export const MATCH_MEMO_MIN_ROWS = 5;

export const OWN_LINE_PREFIX = "自分の動き：";
export const OPPONENT_LINE_PREFIX = "相手の動き：";
// 行の頭は、何の行か伝わるようボタンの文言と同じにした(12/22、運営者の指示)
export const NEXT_LINE_PREFIX = "次に試すこと：";

// 行の型の並び順(上から)
const LINE_PREFIXES = [OWN_LINE_PREFIX, OPPONENT_LINE_PREFIX, NEXT_LINE_PREFIX] as const;

export const MATCH_MEMO_CHIPS: readonly MatchMemoChip[] = [
  { word: "事故", label: "事故", kind: "cause" },
  { word: "プレミ", label: "プレミ", kind: "cause" },
  { word: "サイド落ち", label: "サイド落ち", kind: "cause" },
  { word: "種切れ", label: "種切れ", kind: "cause" },
  { word: "時間切れ", label: "時間切れ", kind: "cause" },
  { word: OWN_LINE_PREFIX, label: "自分の動き", kind: "line" },
  { word: OPPONENT_LINE_PREFIX, label: "相手の動き", kind: "line" },
  { word: NEXT_LINE_PREFIX, label: "次に試すこと", kind: "line" },
];

const CAUSE_SEPARATOR = "／";

// 「次に試すこと：」「次に試すこと:」(半角)のどちらで書いても、その行の型とみなす
function lineKindOf(line: string): number {
  return LINE_PREFIXES.findIndex((prefix) => new RegExp(`^\\s*${prefix.slice(0, -1)}[：:]`).test(line));
}

function isTemplateLine(line: string): boolean {
  return lineKindOf(line) >= 0;
}

function tokensOf(line: string): string[] {
  return line.split(CAUSE_SEPARATOR).map((t) => t.trim());
}

/** 原因の語が、区切られた語としてメモに入っているか(行の型の行は見ない) */
export function hasCauseWord(memo: string, word: string): boolean {
  return memo
    .split("\n")
    .some((line) => !isTemplateLine(line) && tokensOf(line).includes(word));
}

/** その行の型の行の、行末の位置(無ければ -1) */
export function templateLineEnd(memo: string, prefix: string): number {
  const kind = LINE_PREFIXES.indexOf(prefix as (typeof LINE_PREFIXES)[number]);
  let offset = 0;
  for (const line of memo.split("\n")) {
    if (kind >= 0 && lineKindOf(line) === kind) return offset + line.length;
    offset += line.length + 1;
  }
  return -1;
}

/**
 * 原因の語を足す。行の型の行より前に置く(読み返すとき、原因→自分→相手→次の順に並ぶように)。
 *   - 空なら語だけ
 *   - 行の型の行が先頭なら、その上に新しい行で
 *   - それ以外は、最初の行の型の行の直前の行(無ければ最後の行)の末尾に「／」で足す
 */
export function addCauseWord(memo: string, word: string): string {
  if (memo.trim() === "") return word;

  const lines = memo.split("\n");
  const firstTemplate = lines.findIndex(isTemplateLine);
  if (firstTemplate === 0) return [word, ...lines].join("\n");

  const target = firstTemplate > 0 ? firstTemplate - 1 : lines.length - 1;
  const line = lines[target];
  lines[target] = line.trim() === "" ? word : `${line.replace(/\s+$/, "")}${CAUSE_SEPARATOR}${word}`;
  return lines.join("\n");
}

/** 原因の語を外す。区切られた語として入っているものだけを消し、空になった行は詰める */
export function removeCauseWord(memo: string, word: string): string {
  const lines: string[] = [];
  for (const line of memo.split("\n")) {
    if (isTemplateLine(line)) {
      lines.push(line);
      continue;
    }
    const tokens = tokensOf(line);
    if (!tokens.includes(word)) {
      lines.push(line);
      continue;
    }
    const rest = tokens.filter((t) => t !== word && t !== "");
    if (rest.length > 0) lines.push(rest.join(CAUSE_SEPARATOR));
  }
  return lines.join("\n");
}

/**
 * 行の型の行を用意し、続きを書く位置(カーソル)を返す。
 *   - すでにあれば中身は変えず、その行の末尾を返す
 *   - 無ければ、並び順で後ろに来る行の型の行(「自分の動き：」なら「相手の動き：」か「次に試すこと：」)の直前に入れる。
 *     それも無ければ末尾に
 */
export function ensureTemplateLine(memo: string, prefix: string): { memo: string; cursor: number } {
  const end = templateLineEnd(memo, prefix);
  if (end >= 0) return { memo, cursor: end };

  if (memo.trim() === "") return { memo: prefix, cursor: prefix.length };

  const kind = LINE_PREFIXES.indexOf(prefix as (typeof LINE_PREFIXES)[number]);
  const lines = memo.split("\n");
  const before = lines.findIndex((line) => lineKindOf(line) > kind);
  if (before >= 0) {
    lines.splice(before, 0, prefix);
    const cursor = lines.slice(0, before + 1).join("\n").length;
    return { memo: lines.join("\n"), cursor };
  }

  const next = memo.endsWith("\n") ? `${memo}${prefix}` : `${memo}\n${prefix}`;
  return { memo: next, cursor: next.length };
}
