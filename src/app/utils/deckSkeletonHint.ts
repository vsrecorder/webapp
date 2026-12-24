import { DeckDetailInitialDataType } from "@app/types/deck";
import { DeckUsageItemType } from "@app/types/deck_usage_stat";
import { DeckCodeType } from "@app/types/deck_code";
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
  // 最新のバージョンのメモとタグ。無いデッキでは欄ごと出ない
  versionMemo?: string;
  versionTags?: DeckCodeType["tags"];
  // 1つ前のバージョンの番号(「Ver.◯ からの変更」の欄が出る)。無ければ null
  previousVersionNo?: number | null;
  // 全期間の戦績。記録の無いデッキは null
  usage?: DeckUsageItemType | null;
  // きずなLv.。きずなの付いていないデッキは null(きずなの欄が出ない)
  kizunaLevel?: number | null;
  // 先週の環境での同デッキの平均勝率。圏外・スプライト未設定は null
  envWinRate?: number | null;
};

/*
 * 1つ前(古い側)のバージョン。一覧は新しい順。
 * 最初のバージョンや、一覧に無い ID では undefined
 */
export function previousDeckCode(
  deckcodes: DeckCodeType[],
  deckCodeId: string | undefined,
): DeckCodeType | undefined {
  const index = deckcodes.findIndex((dc) => dc.id === deckCodeId);

  return index >= 0 ? deckcodes[index + 1] : undefined;
}

function previousVersionNo(
  deckcodes: DeckCodeType[],
  deckCodeId: string | undefined,
): number | null {
  const previous = previousDeckCode(deckcodes, deckCodeId);
  // 番号は古い順に 1, 2, 3…(getDeckCodeVersionNumber と同じ)。一覧は新しい順
  return previous?.code ? deckcodes.length - deckcodes.indexOf(previous) : null;
}

// ページの初期データ(getDeckDetailInitialData)から、骨格の形に要るものだけを抜き出す
export function deckSkeletonHint(
  deckId: string,
  initial: DeckDetailInitialDataType,
): DeckSkeletonHint {
  // 見せられないデッキでは骨格の先が「表示できません」になる。形を知らせる意味が無い
  if (!initial.deck) return {};

  const latest = initial.deck.latest_deck_code;

  return {
    name: initial.deck.name,
    createdAt: String(initial.deck.created_at),
    isArchived: !isZeroDate(initial.deck.archived_at),
    hasDeckCode: !!latest?.code,
    versionMemo: latest?.memo,
    versionTags: latest?.tags,
    previousVersionNo: initial.deckcodes
      ? previousVersionNo(initial.deckcodes, latest?.id)
      : undefined,
    usage: initial.usage?.decks
      ? (initial.usage.decks.find((deck) => deck.deck_id === deckId) ?? null)
      : undefined,
    kizunaLevel: initial.kizuna?.decks
      ? (initial.kizuna.decks.find((deck) => deck.deck_id === deckId)?.level ?? null)
      : undefined,
    envWinRate: initial.env ? initial.env.winRate : undefined,
  };
}
