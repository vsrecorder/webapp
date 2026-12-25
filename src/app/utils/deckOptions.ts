import { DeckData } from "@app/types/deck";
import { formatJSTDateWithWeekday, toJSTDateString } from "@app/utils/date";

/*
 * 使用デッキの選択肢(記録の作成・かんたん記録・使用デッキの変更)の並び。
 *
 * 上流(GET /api/v1beta/decks/all)へ sort=activity を付けると、お気に入りを先頭に、残りを
 * 「最後に使った日」と「登録した日」の新しいほうが新しい順で返す。よく使うデッキと、登録したばかりの
 * デッキが上に来る(それまでは登録の新しい順で、登録の古い常用デッキが下に埋もれていた)。
 * 並びを知らない古い上流はこの指定を読み飛ばし、登録の新しい順で返す。
 *
 * サーバ描画(records/create・quickRecordServer)と BFF(/api/decks/all)の両方が同じ並びで取ること。
 * 食い違うと、サーバ描画の一覧を裏の取り直しが差し替えた瞬間に選択肢の順が入れ替わる。
 * 相棒デッキ・ダッシュボードなど、選択肢ではない使い方では付けない(登録の新しい順を前提にしている)。
 */
export const DECK_OPTIONS_SORT = "activity";

// BFF の選択肢の一覧(ブラウザ側の取得と、SWR のキーに使う)。
// サーバ側は upstreamUrl`/api/v1beta/decks/all?sort=${DECK_OPTIONS_SORT}` で上流から取る
export const DECK_OPTIONS_BFF_PATH = `/api/decks/all?sort=${DECK_OPTIONS_SORT}`;

/*
 * 選択肢の1行に出す日付。並びの基準と同じ日を出す。
 *
 * 並びは「最後に使った日」と「登録した日」の新しいほうの順なので、最後に使った日のほうが新しい(同じ日を含む)
 * デッキは「最終使用」、まだ使っていない・登録のほうが新しいデッキは「登録日」を出す。
 * 登録日だけを出すと、最近使った順に並んだ行の日付が順不同に見える。
 * 最後に使った日を返さない取り方(古い上流・並びを指定しない取得)では、これまでどおり登録日。
 */
export function deckOptionDateLabel(deck: Pick<DeckData, "created_at" | "last_used_on">): string {
  const registered = `登録日：${formatJSTDateWithWeekday(deck.created_at)}`;
  if (!deck.last_used_on) return registered;

  // "YYYY-MM-DD" は UTC の0時として読まれるが、日本時間でも同じ日になる
  const lastUsed = formatJSTDateWithWeekday(deck.last_used_on);
  if (lastUsed === "") return registered;

  return deck.last_used_on >= toJSTDateString(deck.created_at) ? `最終使用：${lastUsed}` : registered;
}
