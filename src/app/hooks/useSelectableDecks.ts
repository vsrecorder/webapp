"use client";

import { useMemo } from "react";

import useSWR from "swr";

import { SelectableDeckType } from "@app/types/deck";
import { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";

// デッキの選択(記録一覧の絞り込み・月毎の勝率推移・対戦相手のデッキ分析)の候補の1件。
// archived は利用中でないデッキ(アーカイブ済み・削除済み)。sprites はいまのデッキのスプライト(デッキ一覧と同じもの)
export type SelectableDeckOption = {
  id: string;
  name: string;
  archived: boolean;
  sprites: DeckPokemonSpriteType[];
};

async function fetchSelectableDecks(url: string): Promise<SelectableDeckType[]> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Failed to fetch");

  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new Error("Unexpected response");
  return data as SelectableDeckType[];
}

/*
 * デッキの選択の候補。本人のデッキすべて(利用中・アーカイブ済み。記録の無いデッキも含む)と、記録に
 * 残っている削除済みのデッキ(/api/decks/selectable)。期間には左右されない。
 * デッキの使用状況(deck-usage)は対戦から数えるので、記録の無いデッキや対戦の無い記録のデッキが出ず、
 * 候補には使わない。
 *
 * 10分は持ち置かない。記録を作ったりデッキをアーカイブしたりして変わるので、画面を開き直せば取り直す。
 * 同じキーを使うので、ダッシュボードの2つのパネルが同時に開いても取得は1本にまとまる。
 */
export function useSelectableDecks(enabled: boolean) {
  const { data, error, isLoading, mutate } = useSWR<SelectableDeckType[]>(
    enabled ? "/api/decks/selectable" : null,
    fetchSelectableDecks,
    // 失敗しても裏で取り直さない(取り直すたびに一覧の表示が「読み込み中」と「読み込めませんでした」で
    // 入れ替わる。ログインが切れた 401 でも取り直し続ける)。一覧の「再読み込み」で取り直す
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );

  // ID(ULID)の新しい順(API もこの順で返す)
  const decks = useMemo<SelectableDeckOption[]>(
    () =>
      (data ?? [])
        .map((deck) => ({
          id: deck.id,
          name: deck.name,
          archived: deck.archived,
          sprites: deck.pokemon_sprites ?? [],
        }))
        .sort((a, b) => b.id.localeCompare(a.id)),
    [data],
  );

  return {
    decks,
    isLoading,
    // 取得に失敗し、まだ一度も取れていない(前に取れていれば、その一覧を出し続ける)
    isError: Boolean(error) && !data,
    retry: () => void mutate(),
  };
}
