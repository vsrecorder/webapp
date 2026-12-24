import { DeckDetailInitialDataType } from "@app/types/deck";
import { DeckUsageItemType } from "@app/types/deck_usage_stat";
import { isZeroDate } from "@app/utils/date";

/*
 * デッキ詳細の骨格を実体に合わせるための手がかり。
 *
 * デッキ詳細は、戦績・きずな・環境平均・デッキコードの有無で、出る欄と高さが変わる。
 * 何も知らないと「記録が10戦以上あり、デッキコードもある」形になり、違うデッキでは
 * 実体に差し替わったときに下が動く。
 *
 * undefined は「分からない」(骨格は既定の形で描く)、null は「無い」と分かっていること。
 */
export type DeckSkeletonHint = {
  // デッキ名。長い名前は折り返し、先頭のカードの高さが変わる
  name?: string;
  // 登録日とアーカイブの有無。幅の狭い端末では、アーカイブ済みのチップが次の行へ折り返す
  createdAt?: string;
  isArchived?: boolean;
  // 最新のバージョンにデッキコードがあるか。無いと、画像の代わりに案内が出る
  hasDeckCode?: boolean;
  // 全期間の戦績。記録の無いデッキは null
  usage?: DeckUsageItemType | null;
  // きずなLv.。きずなの付いていないデッキは null(きずなの欄が出ない)
  kizunaLevel?: number | null;
  // 先週の環境での同デッキの平均勝率。圏外・スプライト未設定は null
  envWinRate?: number | null;
};

// ページの初期データ(getDeckDetailInitialData)から、骨格の形に要るものだけを抜き出す
export function deckSkeletonHint(
  deckId: string,
  initial: DeckDetailInitialDataType,
): DeckSkeletonHint {
  // 見せられないデッキでは骨格の先が「表示できません」になる。形を知らせる意味が無い
  if (!initial.deck) return {};

  return {
    name: initial.deck.name,
    createdAt: String(initial.deck.created_at),
    isArchived: !isZeroDate(initial.deck.archived_at),
    hasDeckCode: !!initial.deck.latest_deck_code?.code,
    usage: initial.usage?.decks
      ? (initial.usage.decks.find((deck) => deck.deck_id === deckId) ?? null)
      : undefined,
    kizunaLevel: initial.kizuna?.decks
      ? (initial.kizuna.decks.find((deck) => deck.deck_id === deckId)?.level ?? null)
      : undefined,
    envWinRate: initial.env ? initial.env.winRate : undefined,
  };
}
