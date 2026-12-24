import { EventKind } from "@app/components/molecules/EventIcon";
import { MatchNextTryType } from "@app/types/match_next_try";
import { RecordGetByIdResponseType } from "@app/types/record";
import { REGULATION_ID_STANDARD } from "@app/types/regulation";
import { TagType } from "@app/types/tag";
import { readClientCookie } from "@app/utils/clientCookie";
import { NEXT_GYM_PROMPT_DISMISSED_COOKIE, isNextGymPromptDismissed } from "@app/utils/nextGym";
import { NextStepView } from "@app/utils/nextStepView";

/*
 * 記録の骨格を実体に合わせるための手がかり(使用デッキの有無・対戦の件数・タグなど)を、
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

// 記録だけから決まる形
export type RecordShape = {
  // 使用デッキが登録されているか
  hasDeck: boolean;
  // 集計対象外か(最上部に帯が出る)
  ignoreStats: boolean;
  // イベントの種別。補足行の本数と、種別のチップの有無が変わる
  eventKind: EventKind;
  // レギュレーションの補足行が出るか(スタンダード以外)
  showsRegulation: boolean;
  // 付与されているタグ。折り返しの行数は名前の長さで決まるので、件数ではなく中身を持つ
  tags: TagType[];
};

/*
 * 対戦結果の下に出る案内。どちらか1枚まで。出ないと分かっているときは null
 *   gym  … 「次はどこで対戦する？」。中身によらず高さが同じなので、出ることだけ分かればよい
 *   step … 「次に向けて」。高さが中身で決まる
 */
export type RecordNextCard = { kind: "gym" } | { kind: "step"; view: NextStepView } | null;

export type RecordSkeletonHint = Partial<RecordShape> & {
  // 対戦の件数
  matchCount?: number;
  // 前回の「次に試すこと」。空なら、カードが出ないと分かっている
  nextTries?: MatchNextTryType[];
  nextCard?: RecordNextCard;
};

export function recordShape(
  record: Pick<
    RecordGetByIdResponseType,
    | "deck_id"
    | "ignore_stats_flg"
    | "official_event_id"
    | "tonamel_event_id"
    | "regulation_id"
    | "tags"
  >,
): RecordShape {
  return {
    hasDeck: !!record.deck_id,
    ignoreStats: !!record.ignore_stats_flg,
    eventKind: record.official_event_id
      ? "official"
      : record.tonamel_event_id
        ? "tonamel"
        : "unofficial",
    showsRegulation: !!record.regulation_id && record.regulation_id !== REGULATION_ID_STANDARD,
    tags: record.tags ?? [],
  };
}

const hintByRecordId = new Map<string, RecordSkeletonHint>();

function remember(recordId: string, hint: RecordSkeletonHint): void {
  if (typeof window === "undefined" || !recordId) return;
  hintByRecordId.set(recordId, { ...hintByRecordId.get(recordId), ...hint });
}

export function rememberRecordShape(
  record: Parameters<typeof recordShape>[0] & { id: string },
): void {
  remember(record.id, recordShape(record));
}

export function rememberRecordMatchCount(recordId: string, count: number): void {
  remember(recordId, { matchCount: count });
}

export function rememberRecordNextTries(recordId: string, nextTries: MatchNextTryType[]): void {
  remember(recordId, { nextTries });
}

export function rememberRecordNextCard(recordId: string, nextCard: RecordNextCard): void {
  remember(recordId, { nextCard });
}

/*
 * Myジムを登録したら「次はどこで対戦する？」はどの記録にも出なくなる。代わりに
 * 「次に向けて」が出るかは分からないので、「無い」ではなく「知らない」に戻す。
 */
export function forgetRecordNextGymCards(): void {
  for (const [recordId, hint] of hintByRecordId) {
    if (hint.nextCard?.kind === "gym") {
      hintByRecordId.set(recordId, { ...hint, nextCard: undefined });
    }
  }
}

/*
 * まだ覚えていないことだけを覚える。覚えていることのほうが新しいかもしれない画面で使う
 * (「続きを記録」バー。対戦や使用デッキを変えた直後は、取り直しが終わるまで古い)。
 * 分からないことは undefined で渡す(覚えない)。
 */
export function rememberRecordIfUnknown(recordId: string, hint: RecordSkeletonHint): void {
  const known = Object.entries(hint).filter(([, value]) => value !== undefined);
  remember(recordId, { ...Object.fromEntries(known), ...hintByRecordId.get(recordId) });
}

// このタブで覚えていること。覚えていない項目は入らない(骨格は既定の形で描く)
export function recordSkeletonHint(recordId: string | null | undefined): RecordSkeletonHint {
  const hint = (recordId && hintByRecordId.get(recordId)) || {};

  // 覚えたあとに × で閉じた案内は、もう出ない(代わりに何が出るかは分からない)
  if (
    recordId &&
    hint.nextCard?.kind === "gym" &&
    isNextGymPromptDismissed(readClientCookie(NEXT_GYM_PROMPT_DISMISSED_COOKIE), recordId)
  ) {
    return { ...hint, nextCard: undefined };
  }

  return hint;
}
