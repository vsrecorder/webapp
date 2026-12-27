/**
 * プレイヤーズクラブのプレイヤーIDの形。
 *
 * プレイヤーIDは半角数字10桁(シティリーグ結果に載るIDは全件この形)。実在するか・本人のものかは
 * 確かめないが、形だけは登録の前に確かめる。連携は一度すると1ヶ月変えられないので、
 * 桁の打ち間違いや、別のID(マイページでコピーできるバトレコのユーザIDなど)の貼り付けを
 * そのまま登録させない。core 側も同じ形で確かめている(entity.IsValidPlayerId)。
 */
export const PLAYER_ID_LENGTH = 10;

const PLAYER_ID_PATTERN = /^[0-9]{10}$/;

/**
 * 入力されたプレイヤーIDを、登録に使う形へ寄せる。
 *
 * 全角数字は半角にし、区切りとして入りがちな空白・ハイフン(長音記号を含む)は取り除く。
 * 数字以外の文字は残す(残っていれば isValidPlayerId が弾く)。
 */
export function normalizePlayerId(input: string): string {
  return input.normalize("NFKC").replace(/[\s\-‐‑‒–—―ー]/g, "");
}

/** 半角数字10桁かどうか(normalizePlayerId を通したあとの値を渡す)。 */
export function isValidPlayerId(playerId: string): boolean {
  return PLAYER_ID_PATTERN.test(playerId);
}

/**
 * 入力の途中で出す案内。問題が無ければ null。
 *
 * 桁が足りないだけの間は何も言わない(打っている途中で赤くしない)。数字以外が混ざったとき、
 * 桁が多すぎるときだけ知らせる。
 */
export function playerIdInputError(input: string): string | null {
  const normalized = normalizePlayerId(input);
  if (normalized === "") return null;
  if (!/^[0-9]*$/.test(normalized)) {
    return "プレイヤーIDは半角数字10桁です。バトレコのユーザIDとは別のものです";
  }
  if (normalized.length > PLAYER_ID_LENGTH) {
    return `プレイヤーIDは10桁です(いま${normalized.length}桁)`;
  }
  return null;
}

/**
 * 連携の変更が、まだできない期間かどうか(連携から1ヶ月)。
 *
 * 形の合わないプレイヤーIDは、シティリーグの入賞と結び付くことが無いので待たせない
 * (core も locked_until を登録時刻で返すが、画面でも同じに扱う)。
 */
export function isPlayerLinkLocked(
  userPlayer: { player_id: string; locked_until: string } | null | undefined,
  now: Date = new Date(),
): boolean {
  if (userPlayer == null) return false;
  if (!isValidPlayerId(userPlayer.player_id)) return false;
  return new Date(userPlayer.locked_until) > now;
}
