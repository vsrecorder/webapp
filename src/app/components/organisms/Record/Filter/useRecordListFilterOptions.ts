"use client";

import { useMemo, useState } from "react";

import useSWR from "swr";

import useOldestRecordEventDate from "@app/hooks/useOldestRecordEventDate";

import { ChampionshipSeriesType } from "@app/types/championship_series";
import { SelectableDeckType } from "@app/types/deck";
import { EnvironmentType } from "@app/types/environment";
import { StandardRegulationType } from "@app/types/standard_regulation";
import { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";
import { TagType } from "@app/types/tag";
import { todayJSTDateString, toJSTDateString } from "@app/utils/date";
import { currentSeasonValue, seasonOptionsFromChampionshipSeries } from "@app/utils/season";
import { generateYearMonthOptions } from "@app/utils/yearMonthOptions";
import { sortTagsPresetFirst } from "@app/utils/tagOrder";

/*
 * 記録一覧の絞り込みの選択肢(年月・対戦環境・シーズン・レギュレーションマーク・使用デッキ・タグ)。
 *
 * 一覧を開いただけでは取らない。シートを開いたとき(enabled)か、URL の条件にその項目が
 * 入っていてチップに名前を出す必要があるとき(need*)だけ取る。
 */

async function fetchArray<T>(url: string): Promise<T[]> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Failed to fetch");

  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new Error("Unexpected response");
  return data as T[];
}

// ほとんど変わらない一覧なので、フォーカス復帰では取り直さない
const STATIC_OPTIONS = { revalidateOnFocus: false, dedupingInterval: 1000 * 60 * 10 };

// archived は利用中でないデッキ(アーカイブ済み・削除済み)。sprites はいまのデッキのスプライト(デッキ一覧と同じもの)
export type RecordListDeckOption = {
  id: string;
  name: string;
  archived: boolean;
  sprites: DeckPokemonSpriteType[];
};

type Params = {
  userId: string;
  // シートを開いている(すべての選択肢が要る)
  enabled: boolean;
  // チップの名前を出すために要る項目
  needEnvironments?: boolean;
  needSeasons?: boolean;
  needMarks?: boolean;
  needDecks?: boolean;
  needTags?: boolean;
};

export function useRecordListFilterOptions({
  userId,
  enabled,
  needEnvironments = false,
  needSeasons = false,
  needMarks = false,
  needDecks = false,
  needTags = false,
}: Params) {
  /*
   * 一度シートを開いたら、閉じても取得の対象から外さない。
   * enabled のまま閉じるとキーが null に戻り、閉じるアニメーションの間にタグの節や
   * デッキの選択肢が消えてがたつく。開き直すたびに取り直しも走る。
   */
  const [opened, setOpened] = useState(enabled);
  if (enabled && !opened) setOpened(true);
  const active = enabled || opened;

  const { data: environments } = useSWR<EnvironmentType[]>(
    active || needEnvironments ? "/api/environments" : null,
    fetchArray<EnvironmentType>,
    STATIC_OPTIONS,
  );

  // シーズン(チャンピオンシップシリーズ)とレギュレーションマーク(スタンダードレギュレーション)。統計画面の期間の選択と同じ一覧
  const { data: championshipSeries } = useSWR<ChampionshipSeriesType[]>(
    active || needSeasons ? "/api/championship_series" : null,
    fetchArray<ChampionshipSeriesType>,
    STATIC_OPTIONS,
  );
  const { data: standardRegulations } = useSWR<StandardRegulationType[]>(
    active || needMarks ? "/api/standard_regulations" : null,
    fetchArray<StandardRegulationType>,
    STATIC_OPTIONS,
  );

  /*
   * 使用デッキの候補は、本人のデッキすべて(利用中・アーカイブ済み。記録の無いデッキも含む)と、記録に
   * 残っている削除済みのデッキ(/api/decks/selectable)。利用中かどうか(archived)も API が返す。
   * デッキの使用状況(deck-usage)は対戦から数えるので、記録の無いデッキや対戦の無い記録のデッキが出ず、
   * 候補には使わない。記録の無いデッキを選ぶと「条件に合う記録はありません」になる(運営者の判断で出す)。
   *
   * ほかの選択肢と違い10分は持ち置かない。記録を作ったりデッキをアーカイブしたりして変わるので、
   * ページを開き直せば取り直す(一度開いたシートを開き閉じしても、キーは変わらないので取り直さない)。
   */
  const { data: selectableDecks, isLoading: isDecksLoading } = useSWR<SelectableDeckType[]>(
    active || needDecks ? "/api/decks/selectable" : null,
    fetchArray<SelectableDeckType>,
    { revalidateOnFocus: false },
  );

  // 記録に付けられるタグ(大会順位のプリセットと、自分のタグ)
  const { data: myTags } = useSWR<TagType[]>(
    active || needTags ? "/api/tags" : null,
    fetchArray<TagType>,
    STATIC_OPTIONS,
  );
  const { data: presetTags } = useSWR<TagType[]>(
    active || needTags ? "/api/tags/presets?category=placement" : null,
    fetchArray<TagType>,
    STATIC_OPTIONS,
  );

  // 年月の起点は、記録のいちばん古い対戦の月(取れなければ直近12か月)
  const oldestEventDate = useOldestRecordEventDate(active ? userId : null);

  const monthOptions = useMemo(
    () => generateYearMonthOptions(oldestEventDate ?? undefined),
    [oldestEventDate],
  );

  // 年は年月の選択肢と同じ範囲(新しい順)
  const yearOptions = useMemo(
    () => [...new Set(monthOptions.map((option) => option.value.slice(0, 4)))],
    [monthOptions],
  );

  // 始まっていない環境は除き、新しい順に並べる
  const environmentOptions = useMemo(() => {
    const today = todayJSTDateString();
    return (environments ?? [])
      .filter((env) => String(env.from_date).slice(0, 10) <= today)
      .sort((a, b) => String(b.from_date).localeCompare(String(a.from_date)));
  }, [environments]);

  // 始まっているシーズン(上流が新しい順に返す)。既定はいまのシーズン
  const seasonOptions = useMemo(
    () => seasonOptionsFromChampionshipSeries(championshipSeries ?? []),
    [championshipSeries],
  );
  const currentSeason = useMemo(() => currentSeasonValue(championshipSeries ?? []), [championshipSeries]);

  // 始まっているレギュレーションマークを新しい順に。既定はいまのマーク(無ければ始まっている最新)
  const markOptions = useMemo(() => {
    const today = todayJSTDateString();
    return (standardRegulations ?? [])
      .filter((mark) => toJSTDateString(mark.from_date) <= today)
      .sort((a, b) => toJSTDateString(b.from_date).localeCompare(toJSTDateString(a.from_date)));
  }, [standardRegulations]);
  const currentMark = useMemo(() => {
    const today = todayJSTDateString();
    return (markOptions.find((mark) => today <= toJSTDateString(mark.to_date)) ?? markOptions[0])?.id ?? "";
  }, [markOptions]);

  // デッキの名前(チップに出す)
  const deckNames = useMemo(() => {
    const names = new Map<string, string>();
    for (const deck of selectableDecks ?? []) names.set(deck.id, deck.name);
    return names;
  }, [selectableDecks]);

  // ID(ULID)の新しい順に並べる(統計画面のデッキの選択と同じ。API もこの順で返す)
  const deckOptions = useMemo<RecordListDeckOption[]>(
    () =>
      (selectableDecks ?? [])
        .map((deck) => ({
          id: deck.id,
          name: deck.name,
          archived: deck.archived,
          sprites: deck.pokemon_sprites ?? [],
        }))
        .sort((a, b) => b.id.localeCompare(a.id)),
    [selectableDecks],
  );

  // 同じタグが両方に入っていても1つにする
  const tagOptions = useMemo(() => {
    const byId = new Map<string, TagType>();
    for (const tag of [...(presetTags ?? []), ...(myTags ?? [])]) {
      if (!byId.has(tag.id)) byId.set(tag.id, tag);
    }
    return sortTagsPresetFirst([...byId.values()]);
  }, [presetTags, myTags]);

  return {
    monthOptions,
    yearOptions,
    environmentOptions,
    seasonOptions,
    currentSeason,
    markOptions,
    currentMark,
    deckOptions,
    deckNames,
    isDecksLoading,
    tagOptions,
  };
}
