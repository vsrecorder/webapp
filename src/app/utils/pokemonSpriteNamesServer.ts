import { cache } from "react";

import { DeckArchetypeMap } from "@app/types/deck_archetype";
import { coreApiUrl } from "@app/utils/coreApi";
import { spriteNameKey } from "@app/utils/searchText";

/*
 * スプライトの ID → ポケモン名を、サーバ側で引く。
 *
 * 入賞デッキの種類(バトラボのデッキ分類)に付くスプライトの画像に、ポケモン名の alt を付けるために使う。
 * 分類の応答はスプライトの ID しか持たず、そのままでは alt が「448_mega_z」「375」のような ID になる
 * (検索エンジンにも読み上げにも、何の画像か伝わらない)。
 *
 * 一覧(約1,400件)は core-apiserver が持っていて、ほとんど変わらない。Data Cache に 1 日置く。
 * 全件をブラウザへ渡すと 1 ページあたり数十 KB 増えるので、ここで要るぶんだけ分類に書き込んで渡す。
 *
 * 名前は表示の付随物なので、取れなくてもページは出す(空の辞書を返し、alt は ID のままになる)。
 * core-apiserver への取得を数秒つなぎ直す仕組み(fetchCoreApi)は通さず、短い上限で諦める。
 * ここで待つと、分類の取得ごと遅れて入賞カードが出なくなるため。
 */

const REVALIDATE_SECONDS = 60 * 60 * 24;

// 通常は数 ms(Data Cache)〜数十 ms で返る
const TIMEOUT_MS = 2000;

export type PokemonSpriteNames = Record<string, string>;

function parseSpriteNames(body: unknown): PokemonSpriteNames {
  if (!Array.isArray(body)) return {};

  const names: PokemonSpriteNames = {};

  for (const sprite of body) {
    if (!sprite || typeof sprite !== "object") continue;

    const { id, name } = sprite as { id?: unknown; name?: unknown };
    if (typeof id === "string" && id !== "" && typeof name === "string" && name !== "") {
      names[spriteNameKey(id)] = name;
    }
  }

  return names;
}

// 1 回の描画の中では 1 回にまとめる(失敗も「空の辞書」として覚え、待ち直さない)
export const getPokemonSpriteNames = cache(async function getPokemonSpriteNames(): Promise<PokemonSpriteNames> {
  const url = coreApiUrl("/api/v1beta/pokemon-sprites");

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      // cache を明示しないと revalidate が効かない(理由は utils/coreApi.ts)
      cache: "force-cache",
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      console.warn(`core-apiserver responded ${res.status}: ${url}`);

      return {};
    }

    return parseSpriteNames(await res.json());
  } catch (error) {
    console.warn(`failed to fetch pokemon sprite names: ${url}`, error);

    return {};
  }
});

/*
 * 分類の辞書に、スプライトのポケモン名(spriteNames)を書き込んで返す。
 *
 * 名前が 1 つも分からない分類には項目を足さない(元の値をそのまま返す)。
 * 一部だけ分かるときは、分からない枠を空文字にして sprites と添字をそろえる。
 */
export function withSpriteNames(decks: DeckArchetypeMap, names: PokemonSpriteNames): DeckArchetypeMap {
  const ret: DeckArchetypeMap = {};

  for (const [deckCode, archetype] of Object.entries(decks)) {
    const spriteNames = archetype.sprites.map((id) => names[spriteNameKey(id)] ?? "");

    ret[deckCode] = spriteNames.some((name) => name !== "") ? { ...archetype, spriteNames } : archetype;
  }

  return ret;
}
