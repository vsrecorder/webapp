"use client";

import { useMemo } from "react";

import useSWR from "swr";

import { PokemonSpriteType } from "@app/types/pokemon_sprite";
import { SpriteNames, spriteNameKey } from "@app/utils/searchText";

async function fetcher(url: string): Promise<PokemonSpriteType[]> {
  const res = await fetch(url, { method: "GET", headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Failed to fetch");

  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new Error("Unexpected response");
  return data as PokemonSpriteType[];
}

const EMPTY: SpriteNames = new Map();

/*
 * スプライトの ID → ポケモン名。選択肢・候補を、アイコンのポケモン名でも探せるようにするために使う
 * (デッキや相手のデッキの応答は、スプライトの ID しか持たない)。
 *
 * 一覧(約1,400件・転送 19KB ほど)は、要るとき(enabled。検索語が入った、選択肢を開いた)にだけ取る。
 * アイコン選択(SpritePickerPanel)などと同じ URL なので、SWR の控えを共有する。
 * 届くまで・取れなかったときは空の Map を返す(呼び出し側は名前だけで探す。検索そのものは止めない)。
 */
export function usePokemonSpriteNames(enabled: boolean): SpriteNames {
  const { data } = useSWR<PokemonSpriteType[], Error>(enabled ? "/api/pokemon-sprites" : null, fetcher, {
    // ほとんど変わらない一覧なので、フォーカス復帰では取り直さない
    revalidateOnFocus: false,
    // 控えがあれば取り直さない(検索のたび・モーダルを開くたびに 1,400 件を取り直さない)
    revalidateIfStale: false,
    shouldRetryOnError: false,
  });

  return useMemo(() => {
    if (!Array.isArray(data)) return EMPTY;
    return new Map(data.map((sprite) => [spriteNameKey(sprite.id), sprite.name]));
  }, [data]);
}
