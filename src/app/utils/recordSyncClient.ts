import { RecordGetByIdResponseType } from "@app/types/record";

/*
 * 記録カードで変えた記録(タグ・レギュレーション・集計対象外)や消した記録を、同じ記録を出している
 * ほかのカードへ行き渡らせる。
 *
 * 記録一覧は、一度開いたタブ(すべて・公式・Tonamel・自由形式)を隠したまま残す。同じ記録のカードが
 * タブごとに別々に居て、それぞれが自分の記録を state に持つので、知らせないと別のタブには変える前の
 * カード・消したはずのカードが残る。
 *
 * 見た目だけの話では済まない。記録の更新は全項目を手元の記録から送り直す(updateRecordFields)ので、
 * 古いカードから別の項目を変えると、先に変えた項目がサーバでも元に戻る。
 */

// record が null なら、その記録は削除された
type Listener = (recordId: string, record: RecordGetByIdResponseType | null) => void;

const listeners = new Set<Listener>();

// 記録の変更・削除を受け取る(記録カードが使う)。戻り値で解除する
export function subscribeRecordChanges(listener: Listener): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

// カードが持つ記録を変えた・消したあとに呼ぶ
export function notifyRecordChanged(
  recordId: string,
  record: RecordGetByIdResponseType | null,
): void {
  for (const listener of [...listeners]) {
    try {
      listener(recordId, record);
    } catch (error) {
      // 1枚のカードの失敗で、残りのカードへの通知を止めない
      console.error(error);
    }
  }
}
