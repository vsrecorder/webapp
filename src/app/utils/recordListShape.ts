import { readClientCookie, writeClientCookie } from "@app/utils/clientCookie";
import {
  RECORD_LIST_SHAPE_COOKIE,
  RECORD_LIST_SHAPE_COOKIE_MAX_AGE,
  RecordCardShape,
  RecordsTab,
  UNKNOWN_RECORD_LIST_SHAPE,
  formatRecordListShape,
  parseRecordListShape,
} from "@app/utils/recordListPrefs";

/*
 * 記録一覧の形をブラウザの cookie に覚える(何のためかは recordListPrefs の
 * RECORD_LIST_SHAPE_COOKIE)。
 */

export function readRecordListShapeValue(): string {
  return readClientCookie(RECORD_LIST_SHAPE_COOKIE) ?? "";
}

function write(next: string): void {
  if (next === readRecordListShapeValue()) return;
  writeClientCookie(RECORD_LIST_SHAPE_COOKIE, next, RECORD_LIST_SHAPE_COOKIE_MAX_AGE);
}

// 表示した一覧(絞り込みなし)を覚える
export function rememberRecordList(tab: RecordsTab, cards: RecordCardShape[]): void {
  // 「すべて」が0件なら、ほかのタブも必ず0件
  const next =
    tab === "all" && cards.length === 0
      ? { all: [], official: [], tonamel: [], unofficial: [] }
      : { ...parseRecordListShape(readRecordListShapeValue()), [tab]: cards };
  write(formatRecordListShape(next));
}

/*
 * 全部のタブの形を忘れる。記録の作成・削除と、開催日・イベントの変更で呼ぶ。
 * 忘れないと、最初の記録を付けた人の一覧で、0件の形の骨格が一度出てしまう。
 */
export function forgetRecordLists(): void {
  write(formatRecordListShape(UNKNOWN_RECORD_LIST_SHAPE));
}
