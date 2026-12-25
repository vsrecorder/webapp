import { DeckCodeType } from "@app/types/deck_code";
import { DeckUsageStatType } from "@app/types/deck_usage_stat";
import { KizunaType } from "@app/types/kizuna";
import { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";
import { TagType } from "@app/types/tag";
import { isZeroDate } from "@app/utils/date";

export type DeckData = {
  id: string;
  created_at: Date;
  archived_at: Date;
  // お気に入りに設定した日時。未設定のときはゼロ値(年が1)が返る。
  // 判定には isFavoritedDeck() を使う。
  favorited_at: Date;
  user_id: string;
  name: string;
  private_flg: boolean;
  latest_deck_code: DeckCodeType;
  pokemon_sprites: DeckPokemonSpriteType[];
  // 付与されたタグ。未設定のデッキでは空配列。
  tags: TagType[];
  // 本人の記録で最後に使った日("2026-12-20")。一度も使っていなければ空文字。
  // 一覧を最近使った順で取ったときと、使用デッキの選択肢の並び(sort=activity)で取ったときだけ返る
  // (カード・選択肢の行に並びの理由を出す)。ほかでは項目が無い。
  last_used_on?: string;
};

// 記録一覧の絞り込みで使用デッキに選べるデッキ(GET /api/decks/selectable の1件)。本人のデッキすべて
// (利用中・アーカイブ済み。記録の無いデッキも含む)と、記録に残っている削除済みのデッキ。
// archived は利用中でないこと(アーカイブ済み・削除済み)。pokemon_sprites はデッキのいまのスプライト
export type SelectableDeckType = {
  id: string;
  name: string;
  archived: boolean;
  pokemon_sprites: DeckPokemonSpriteType[];
};

export type DeckType = {
  cursor: string;
  data: DeckData;
};

export type DeckGetResponseType = {
  limit: number;
  offset: number;
  cursor: string;
  decks: DeckType[];
  // BFF(/api/decks)が付ける。1件多く取って決めた「次のページがあるか」と、
  // 次ページ先頭のデッキID(取得済みのお気に入りと重複していないかの判定に使う)。
  // バックエンドの生の応答には無いので任意
  has_next?: boolean;
  next_first_id?: string;
  // 同じ条件(利用中かどうか・絞り込み)に当たるデッキの件数(続きをすべて読んだときの合計)。
  // 上流が先頭のページ(カーソルなし)でだけ返す。続きのページと、件数を返さない古い上流では無い
  total_count?: number;
};

// デッキ一覧(/decks)の初期表示のためにサーバで取っておくデータ。
// 取れなかったものは null(クライアントが取り直す)
export type DecksInitialDataType = {
  // このサーバ描画を識別する値。戻る操作でサーバ描画の結果が使い回されると同じ値が返るので、
  // クライアントは「いま取られたデータか」を見分けられる(utils/serverRenderFreshness)
  renderId: string;
  // 利用中のデッキの1ページ目(BFF /api/decks と同じ形)
  decks: DeckGetResponseType | null;
  // 全デッキのきずなLv.
  kizuna: KizunaType | null;
  // 全期間の戦績
  usage: DeckUsageStatType | null;
  // 利用中が0件のときだけ調べる、アーカイブ済みのデッキの有無。調べていない・取れなければ null
  hasArchived: boolean | null;
};

// デッキ詳細(/decks/[id])の初期表示のためにサーバで取っておくデータ。
// 取れなかったものは null(クライアントが取り直す)
export type DeckDetailInitialDataType = {
  // このサーバ描画を識別する値(DecksInitialDataType の renderId と同じ使い方)
  renderId: string;
  // 開いた人に見せられないデッキか(他人のデッキ・削除済み・存在しない ID)。true ならページは
  // notFound() で「このデッキは表示できません」を出す
  deckUnavailable: boolean;
  deck: DeckGetByIdResponseType | null;
  // このデッキの全バージョン(新しい順)。取れなければ null
  deckcodes: DeckCodeType[] | null;
  // 全デッキのきずなLv.(このデッキ分だけ抜き出して使う)
  kizuna: KizunaType | null;
  // 全期間の戦績(同上)
  usage: DeckUsageStatType | null;
  /*
   * 先週の環境での同デッキの平均勝率(0〜1。圏外・スプライト未設定なら winRate が null)。
   * week と spriteKey は、この値がどの週・どのスプライトの組に対するものか。
   * クライアントは、今の週・今のスプライトと一致するあいだだけこの値を使う
   * (スプライトを編集したら取り直す)。価値メーターが無効・取得失敗なら null
   */
  env: { week: string; spriteKey: string; winRate: number | null } | null;
};

export type DeckCreateRequestType = {
  name: string;
  private_flg: boolean;
  deck_code: string;
  private_deck_code_flg: boolean;
  pokemon_sprites: DeckPokemonSpriteType[];
  tag_ids: string[];
};

export type DeckUpdateRequestType = {
  name: string;
  private_flg: boolean;
  pokemon_sprites: DeckPokemonSpriteType[];
  tag_ids: string[];
};

export type DeckGetAllType = DeckData[];

export type DeckGetByIdResponseType = DeckData;

export type DeckCreateResponseType = DeckData;

export type DeckUpdateResponseType = DeckData;

export type DeckArchiveResponse = DeckData;

export type DeckUnarchiveResponse = DeckData;

export type DeckFavoriteResponse = DeckData;

export type DeckUnfavoriteResponse = DeckData;

// お気に入りかどうか。APIは未設定時にゼロ値(0001-01-01)を返すため、
// archived_at と同じく「年が1でない」ことで判定する。
export function isFavoritedDeck(deck: { favorited_at?: Date } | null): boolean {
  if (!deck?.favorited_at) return false;

  return !isZeroDate(deck.favorited_at);
}
