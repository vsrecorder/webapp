import { mutate } from "swr";

import { DECK_OPTIONS_BFF_PATH } from "@app/utils/deckOptions";

/*
 * 使用デッキの選択肢(記録の作成・かんたん記録・使用デッキの変更)が、SWR に持つ一覧。
 *
 * 選択肢はサーバ描画で取った一覧(fallbackData)を最初の描画に使うが、SWR は前に取った結果が
 * 残っているとそちらを優先する。デッキを登録・削除・アーカイブしたり、名前・お気に入り・
 * バージョンを変えたりしたあとに記録の作成を開くと、取り直しが届くまで変える前の一覧が出る
 * (登録したばかりのデッキが無い・消したデッキが残っている)。
 *
 * デッキを変えた側が forgetDeckOptions で残っている一覧を捨てる。捨てておけば、次に開いたときは
 * サーバ描画の新しい一覧から始まる(サーバ描画のほうは、同じ操作のあとに refreshPrefetchedPages で
 * 捨てている)。
 */
// キーは取得先そのもの(最近使った順の指定つき。utils/deckOptions)
export const DECK_OPTIONS_SWR_KEY = DECK_OPTIONS_BFF_PATH;

// 選択肢に出るデッキ(利用中のデッキとその名前・スプライト・最新バージョン・お気に入り)を変えたあとに呼ぶ
export function forgetDeckOptions(): void {
  // 選択肢を出している部品がいまあれば、その場で取り直させる(無ければ捨てるだけ)
  void mutate(DECK_OPTIONS_SWR_KEY, undefined, { revalidate: true });
}
