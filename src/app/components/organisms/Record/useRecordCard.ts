"use client";

import { useEffect, useRef, useState } from "react";

import { useDisclosure } from "@heroui/react";

import { useSeededResource } from "@app/hooks/useSeededResource";
import { DeckGetByIdResponseType } from "@app/types/deck";
import { MatchGetResponseType, MatchSummaryType } from "@app/types/match";
import { OfficialEventGetByIdResponseType } from "@app/types/official_event";
import {
  RecordCardDeckType,
  RecordGetByIdResponseType,
  RecordType,
} from "@app/types/record";
import { TonamelEventGetByIdResponseType } from "@app/types/tonamel_event";
import { UnofficialEventGetByIdResponseType } from "@app/types/unofficial_event";
import { fetchDeckCodeForCard, subscribeDeckCodeSprites } from "@app/utils/deckCodeSpriteClient";
import { resolveVersionSprites } from "@app/utils/deckSprite";
import { summarizeMatches } from "@app/utils/match";
import { REOPEN_MODAL_RECORD_ID } from "@app/utils/recordModalReopen";
import { notifyRecordChanged, subscribeRecordChanges } from "@app/utils/recordSyncClient";
import { writeSessionStorage } from "@app/utils/sessionStorageStore";
import { useReturnTargetItem } from "@app/hooks/useReturnTargetItem";

/*
 * 記録カード(公式 / Tonamel / 自由形式)で共通の状態。
 *
 * 一覧 API が各記録に付ける周辺情報(details: デッキ・対戦の集計・イベント)を初期値にし、
 * 無いときだけカードが自分で取る(useSeededResource)。イベントの取得は種別ごとに違うので
 * 各カードが持ち、ここでは共通のデッキ・対戦・記録本体・モーダル再開を扱う。
 */

// 記録一覧の各カード部品(OfficialEventRecord など)が受け取る props
export type RecordCardProps = {
  recordData: RecordType;
  enableDisplayRecordModal: boolean;
  onReopenComplete?: () => void;
  // 再開対象として reopenModalRecordId を消費してよいか。
  // 記録一覧では「すべて」タブと種別タブで同じ記録が重複マウントされるため、
  // アクティブなタブのインスタンスだけ true にしてキーの奪い合いを防ぐ。
  enableReopen?: boolean;
  // 親モーダルが落ち着き、記録モーダルを開いてよい状態か。
  // 親モーダル（デッキの記録一覧モーダル）が無い場合は常に true。
  reopenReady?: boolean;
  // デッキの記録一覧モーダル内で表示されているか（記録モーダルのバックドロップ調整用）。
  nestedInModal?: boolean;
};

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  return (await res.json()) as T;
}

// 周辺情報を自分で取るときの取得関数(一覧 API に details が無かったときだけ使う)
export const fetchOfficialEventById = (id: number) =>
  fetchJson<OfficialEventGetByIdResponseType>(`/api/official_events/${id}`);

export const fetchTonamelEventById = (id: string) =>
  fetchJson<TonamelEventGetByIdResponseType>(`/api/tonamel_events/${id}`);

export const fetchUnofficialEventById = (id: string) =>
  fetchJson<UnofficialEventGetByIdResponseType>(`/api/unofficial_events/${id}`);

const fetchDeckById = (id: string): Promise<RecordCardDeckType> =>
  fetchJson<DeckGetByIdResponseType>(`/api/decks/${id}`);

const fetchMatchSummary = async (recordId: string): Promise<MatchSummaryType> =>
  summarizeMatches(await fetchJson<MatchGetResponseType[]>(`/api/records/${recordId}/matches`));

// 対戦の集計が取れていない(取得中・失敗)ときの表示用
export const EMPTY_MATCH_SUMMARY: MatchSummaryType = {
  total: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  has_group_match: false,
  has_bo3: false,
};

type Options = Pick<
  RecordCardProps,
  "recordData" | "onReopenComplete" | "enableReopen" | "reopenReady"
> & {
  // イベント情報の取得中か。モーダルの再開はイベントが揃ってから行う
  eventLoading: boolean;
};

export function useRecordCard({
  recordData,
  onReopenComplete,
  enableReopen = true,
  reopenReady = true,
  eventLoading,
}: Options) {
  const [record, setRecord] = useState<RecordGetByIdResponseType | null>(recordData.data);

  // 一覧の取り直しで記録そのものが差し替わったら追随する
  // (記録モーダルからの更新は setRecord で入り、一覧側は変わらないので上書きされない)
  const dataRef = useRef(recordData.data);
  // ほかのカードへ知らせ済み(または外から受け取った)記録。これと違う記録を持ったら、このカードで
  // 変えた・消したということなので知らせる
  const syncedRef = useRef<RecordGetByIdResponseType | null>(recordData.data);
  useEffect(() => {
    if (dataRef.current === recordData.data) return;
    dataRef.current = recordData.data;
    // 一覧の取り直しで入った記録は知らせない(前に始めた取得の結果で、ほかのカードがこのあいだに
    // 変えた内容を巻き戻さないため)
    syncedRef.current = recordData.data;
    setRecord(recordData.data);
  }, [recordData.data]);

  /*
   * 同じ記録を出しているほかのカード(記録一覧の別のタブなど)と記録をそろえる。
   * このカードの記録モーダルで変えた・消したら知らせ、ほかのカードが変えたら受け取る
   * (utils/recordSyncClient)。
   */
  const syncId = recordData.data.id;
  useEffect(() => {
    if (syncedRef.current === record) return;
    syncedRef.current = record;
    notifyRecordChanged(syncId, record);
  }, [record, syncId]);
  useEffect(
    () =>
      subscribeRecordChanges((changedId, changed) => {
        if (changedId !== syncId) return;
        syncedRef.current = changed;
        setRecord(changed);
      }),
    [syncId],
  );

  const deck = useSeededResource(record?.deck_id, fetchDeckById, recordData.details?.deck);

  /*
   * 使用バージョン。バージョンにスプライトの設定があれば、デッキのスプライトより優先して出す。
   * デッキが外れている記録では引かない(デッキ行ごと出さないため)。
   *
   * 取得できなくてもカードは出す(失敗を画面に出さない)。そのあいだはデッキのスプライトで
   * 描くことになるが、名前も勝敗も合っていて、スプライトだけが「バージョン固有のもの」から
   * 「デッキのもの」に落ちるだけなので、カードごとエラーにするより実害が小さい。
   */
  const deckCode = useSeededResource(
    record?.deck_id ? record.deck_code_id : null,
    // 同じバージョンの記録が並んでも、取得中の1本を分け合う
    fetchDeckCodeForCard,
    recordData.details?.deck_code,
  );

  /*
   * 表示中にこのバージョンのスプライトが変えられたら(バージョン履歴での編集)、その場で追随する。
   * 一覧 API が付けた値は state に持っているだけなので、知らされないと再読み込みまで前の絵のまま。
   * いま出しているバージョンのものだけを差し替える(取得中なら、取得の結果に任せる)。
   */
  const setDeckCodeData = deckCode.setData;
  useEffect(
    () =>
      subscribeDeckCodeSprites((changed) => {
        setDeckCodeData((prev) =>
          prev && prev.id === changed.id
            ? { ...prev, pokemon_sprites: changed.pokemon_sprites }
            : prev,
        );
      }),
    [setDeckCodeData],
  );
  // 鍵(記録の使用バージョン)と一致する結果だけを使う。モーダルで使用バージョンを変えた直後は
  // 前のバージョンの結果が残っているため、そのまま使うと一瞬だけ別バージョンのスプライトが出る
  const deckCodeSprites =
    deckCode.data && deckCode.data.id === record?.deck_code_id
      ? deckCode.data.pokemon_sprites
      : undefined;
  const deckSprites = deck.data
    ? resolveVersionSprites(deck.data.pokemon_sprites, deckCodeSprites)
    : undefined;

  const matches = useSeededResource(
    record?.id,
    fetchMatchSummary,
    recordData.details?.matches,
  );

  /*
   * 対戦の集計を一度も取得できていないうちに失敗したか。
   * 失敗を 0勝0敗 のまま描くと「対戦なし」と見分けが付かず、対戦を持つ記録に
   * 「対戦なし」と言ってしまうため、カード側で 0件 と分けて出す。
   *
   * useSeededResource の error は取り直しを始めた時点で false へ戻るので、そのまま使うと
   * 「エラー → 骨格 → エラー」と往復する。取り直して成功するまでは立てたままにする。
   *
   * 覚える鍵は取得に使ったもの(state の record.id)にする。props(recordData.data.id)で
   * 覚えると、一覧の取り直しでカードが別の記録に差し替わった描画では、まだ取得が
   * 旧記録のままなのに新記録の失敗として記録してしまう(record の差し替えは effect で
   * 1描画遅れる)。鍵を揃えておけば、差し替え後の描画で失敗は自然に外れる。
   */
  const matchesKey = record?.id ?? null;
  const [failedMatchesId, setFailedMatchesId] = useState<string | null>(null);
  const matchesFailed = failedMatchesId !== null && failedMatchesId === matchesKey;
  if (matches.error && matches.data === null && !matchesFailed && matchesKey !== null) {
    setFailedMatchesId(matchesKey);
  } else if (matchesFailed && matches.data !== null) {
    setFailedMatchesId(null);
  }

  const disclosure = useDisclosure();
  const { onOpen } = disclosure;

  // 最新の onReopenComplete(描画中に ref を書かず、effect で追随させる)
  const onReopenCompleteRef = useRef(onReopenComplete);
  useEffect(() => {
    onReopenCompleteRef.current = onReopenComplete;
  }, [onReopenComplete]);

  /*
   * この記録が戻り遷移の再開対象か。sessionStorage のフラグを「外部ストア」として描画中に読み
   * (useSessionStorageItem)、この記録の id と一致するときだけ。
   * 開いたらフラグを消す(一覧側の handleReopenComplete でも消す)ので、その場で false に戻る
   */
  const recordId = recordData.data.id;
  // 表示中に書かれたフラグ(このモーダルから詳細ページへ進む直前)は受け取らない。
  // 受け取るとその場で開き直してフラグを消し、戻ってきたときに開き直せなくなる(useReturnTargetItem)
  const pendingId = useReturnTargetItem(REOPEN_MODAL_RECORD_ID);
  const shouldReopen = enableReopen && pendingId !== null && pendingId === recordId;
  // 一度開いたら、同じ再開で開き直さない
  const reopenedRef = useRef(false);

  // イベント情報が揃ったらスクロール通知 + モーダルオープン。
  // 親モーダルが落ち着く（reopenReady）まで待ってから開く。
  useEffect(() => {
    if (!shouldReopen) {
      reopenedRef.current = false;
      return;
    }
    if (eventLoading || !reopenReady || reopenedRef.current) return;

    reopenedRef.current = true;
    onReopenCompleteRef.current?.();
    onOpen();
    writeSessionStorage(REOPEN_MODAL_RECORD_ID, null);
  }, [shouldReopen, eventLoading, reopenReady, onOpen]);

  return {
    record,
    setRecord,
    deck,
    // カードに出すスプライト(バージョンに設定があればそれ、無ければデッキのもの)
    deckSprites,
    // 集計が無い間は 0 勝 0 敗(「対戦なし」)として描く。
    // 取得できなかったときは matchesFailed 側で分けるので、この値は使わない
    matchSummary: matches.data ?? EMPTY_MATCH_SUMMARY,
    // 失敗しているあいだは骨格を出さない(取り直し中もバッジのアイコンを回すだけにする)
    loadingMatches: matches.loading && !matchesFailed,
    matchesFailed,
    retryingMatches: matchesFailed && matches.loading,
    retryMatches: matches.retry,
    disclosure,
  };
}
