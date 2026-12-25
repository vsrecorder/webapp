"use client";

import { useEffect, useMemo, useRef } from "react";

import useSWR from "swr";

import {
  fetchArray,
  useRecordListFilterOptions,
} from "@app/components/organisms/Record/Filter/useRecordListFilterOptions";

import { TagType } from "@app/types/tag";
import { sortTagsPresetFirst } from "@app/utils/tagOrder";

// デッキ一覧の絞り込みで選べるタグ(本人のデッキに付いているタグ)の取得先
export const DECK_FILTER_TAGS_KEY = "/api/decks/tags";

type Params = {
  userId: string;
  // シートを開いている(すべての選択肢が要る)
  enabled: boolean;
  // チップの名前を出すために要る項目
  needEnvironments?: boolean;
  needMarks?: boolean;
  needTags?: boolean;
};

/*
 * デッキ一覧の絞り込みの選択肢(期間と、デッキに付いているタグ)。
 *
 * 期間(年月・対戦環境・シーズン・レギュレーションマーク)は記録一覧と同じ選択肢を使う。
 * 年月の起点も同じく、本人の記録のいちばん古い対戦の月(「記録での使用」は記録の日付で判定するため)。
 * 一覧を開いただけでは取らない。シートを開いたとき(enabled)か、URL の条件にその項目が
 * 入っていてチップに名前を出す必要があるとき(need*)だけ取る。
 */
export function useDeckListFilterOptions({
  userId,
  enabled,
  needEnvironments = false,
  needMarks = false,
  needTags = false,
}: Params) {
  const { active, monthOptions, yearOptions, environmentOptions, seasonOptions, currentSeason, markOptions, currentMark } =
    useRecordListFilterOptions({
      userId,
      enabled,
      needEnvironments,
      needMarks,
      periodOnly: true,
    });

  /*
   * タグは、本人のデッキに付いているものだけを出す(付いていないタグを選んでも必ず0件になるため)。
   * デッキのタグはこの画面のデッキモーダルからも変えられるので、長く持たない:
   * フォーカス復帰では取り直さないが、シートを開くたびに取り直す(下の effect)。
   */
  const { data: tags, mutate: mutateTags } = useSWR<TagType[]>(
    active || needTags ? DECK_FILTER_TAGS_KEY : null,
    fetchArray<TagType>,
    { revalidateOnFocus: false },
  );

  // シートを開いたときに取り直す。まだ一度も取れていないときは、キーが立った時点の取得に任せる
  const hasTagsRef = useRef(false);
  useEffect(() => {
    hasTagsRef.current = tags !== undefined;
  }, [tags]);
  useEffect(() => {
    if (enabled && hasTagsRef.current) void mutateTags();
  }, [enabled, mutateTags]);

  const tagOptions = useMemo(() => sortTagsPresetFirst(tags), [tags]);

  return {
    monthOptions,
    yearOptions,
    environmentOptions,
    seasonOptions,
    currentSeason,
    markOptions,
    currentMark,
    tagOptions,
  };
}
