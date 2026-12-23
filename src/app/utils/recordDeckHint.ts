/*
 * 記録に使用デッキが登録されているかを、画面(タブ)が開いているあいだだけ覚えておく。
 *
 * 記録詳細の骨格は記録を取る前に出すため、使用デッキが未登録の記録でも「デッキ情報」の区画を
 * 出してしまい、実体に差し替わると下が大きくせり上がる。記録情報モーダルなど手前の画面で
 * 分かっていることを引き継いで、骨格を実体に合わせる。
 *
 * 見た目を寄せるためだけの手がかりなので、永続化はしない。読み込み直した直後は何も覚えて
 * おらず、サーバの描画とも食い違わない。サーバでは利用者どうしで混ざるので覚えない。
 */
const hasDeckByRecordId = new Map<string, boolean>();

export function rememberRecordDeck(recordId: string, deckId: string | null | undefined): void {
  if (typeof window === "undefined" || !recordId) return;
  hasDeckByRecordId.set(recordId, !!deckId);
}

// 覚えていない記録は、登録ありとして扱う
export function recordHasDeckHint(recordId: string | null | undefined): boolean {
  return (recordId && hasDeckByRecordId.get(recordId)) !== false;
}
