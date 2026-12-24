/*
 * 記録の骨格を実体に合わせるための手がかり(使用デッキの有無・対戦の件数)を、
 * 画面(タブ)が開いているあいだだけ覚えておく。
 *
 * 記録詳細の骨格は記録を取る前に出すため、何も知らないと「使用デッキ登録済み・対戦3件」の
 * 形になり、違う記録では実体に差し替わったときに下が大きく動く。記録情報モーダルや記録の
 * 作成など、手前の画面で分かっていることを引き継いで、骨格を実体に合わせる。
 *
 * 見た目を寄せるためだけの手がかりなので、永続化はしない。読み込み直した直後は何も覚えて
 * おらず、サーバの描画とも食い違わない(そのときの手がかりはサーバが取る。
 * RecordSkeletonHintProvider)。サーバでは利用者どうしで混ざるので覚えない。
 */
export type RecordSkeletonHint = {
  // 使用デッキが登録されているか
  hasDeck?: boolean;
  // 対戦の件数
  matchCount?: number;
};

const hasDeckByRecordId = new Map<string, boolean>();
const matchCountByRecordId = new Map<string, number>();

export function rememberRecordDeck(recordId: string, deckId: string | null | undefined): void {
  if (typeof window === "undefined" || !recordId) return;
  hasDeckByRecordId.set(recordId, !!deckId);
}

export function rememberRecordMatchCount(recordId: string, count: number): void {
  if (typeof window === "undefined" || !recordId) return;
  matchCountByRecordId.set(recordId, count);
}

/*
 * まだ覚えていないことだけを覚える。覚えていることのほうが新しいかもしれない画面で使う
 * (「続きを記録」バー。対戦や使用デッキを変えた直後は、取り直しが終わるまで古い)。
 * 分からないことは undefined で渡す(覚えない)。
 */
export function rememberRecordIfUnknown(
  recordId: string,
  { hasDeck, matchCount }: RecordSkeletonHint,
): void {
  if (typeof window === "undefined" || !recordId) return;
  if (hasDeck !== undefined && !hasDeckByRecordId.has(recordId)) {
    hasDeckByRecordId.set(recordId, hasDeck);
  }
  if (matchCount !== undefined && !matchCountByRecordId.has(recordId)) {
    matchCountByRecordId.set(recordId, matchCount);
  }
}

// 覚えていない記録は undefined(骨格は登録ありの形で描く)
export function recordHasDeckHint(recordId: string | null | undefined): boolean | undefined {
  return recordId ? hasDeckByRecordId.get(recordId) : undefined;
}

// 覚えていない記録は undefined(骨格は既定の件数で描く)
export function recordMatchCountHint(recordId: string | null | undefined): number | undefined {
  return recordId ? matchCountByRecordId.get(recordId) : undefined;
}
