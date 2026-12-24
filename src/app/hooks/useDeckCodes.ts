"use client";

import { useCallback, useEffect, useRef } from "react";

import useSWR, { useSWRConfig } from "swr";

import { DeckCodeType } from "@app/types/deck_code";

// デッキコード一覧の取得先。件数を出す側(ShowDeckModal の「◯件」・DeckCard 等)と
// バージョン履歴(DisplayDeckCodes)が同じデッキを指すので、鍵を1か所で決めておき、
// 取り直しの対象がずれないようにする。
export function deckCodesKey(deckId: string) {
  return `/api/decks/${deckId}/deckcodes`;
}

async function fetcher(url: string): Promise<DeckCodeType[]> {
  const res = await fetch(url, {
    // バージョンの追加・削除の直後に取り直すため、HTTPキャッシュに当てさせない
    // (バージョン履歴側の fetchDeckCodesByDeckId と同じ扱い)
    cache: "no-store",
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  return res.json();
}

// 指定したデッキに紐づく全デッキコード（＝全バージョン）を取得する。
// レスポンスは作成日時の降順（新しい順）で返る。
//
// watchDeckCodeId には、現在選択中のデッキコードID（deckcode.id）を渡す。
// 新バージョンの作成・削除で選択中のIDが変わったときに一覧を再取得し、
// 新しいバージョンが一覧に反映されないまま通し番号が求まらなくなる
// （表示が「取得中...」のまま固定される）事態を防ぐ。
//
// initial / isInitialFresh はサーバの描画で取った一覧(デッキ詳細)。扱いは useDeckUsageAllTime と
// 同じで、いま取られたものならマウント時の取り直しをやめ、以前の訪問で残ったキャッシュを上書きする。
export function useDeckCodes(
  deckId: string | null | undefined,
  watchDeckCodeId?: string | null,
  initial?: DeckCodeType[] | null,
  isInitialFresh = false,
) {
  const initialDeckCodes = initial ?? undefined;
  const canSkipRevalidation = isInitialFresh && initialDeckCodes !== undefined;

  const { data, error, isLoading, mutate } = useSWR<DeckCodeType[], Error>(
    deckId ? deckCodesKey(deckId) : null,
    fetcher,
    {
      fallbackData: initialDeckCodes,
      revalidateOnMount: canSkipRevalidation ? false : undefined,
    },
  );

  useEffect(() => {
    if (!canSkipRevalidation) return;

    void mutate(initialDeckCodes, { revalidate: false });
  }, [canSkipRevalidation, initialDeckCodes, mutate]);

  /*
   * 取り直すのは「同じデッキのまま、表示中のバージョンだけが変わった」ときに限る。
   * 初めて描いたときやデッキが変わったときは、SWR が鍵の取得をすでに始めているので、
   * ここでも取ると同じ一覧を2回取ることになる(デッキ詳細を開くたびに2本出ていた)。
   */
  const lastWatchedRef = useRef<{
    deckId: string | null | undefined;
    watch: string | null | undefined;
  } | null>(null);
  useEffect(() => {
    const last = lastWatchedRef.current;
    lastWatchedRef.current = { deckId, watch: watchDeckCodeId };
    if (!last || last.deckId !== deckId) return;
    if (!deckId || !watchDeckCodeId || last.watch === watchDeckCodeId) return;
    mutate();
    // mutate は同一キーである限り安定している
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId, watchDeckCodeId]);

  return {
    deckcodes: data,
    isLoading,
    error,
    mutate,
  };
}

/*
 * バージョンの増減を、件数を出している側(ShowDeckModal の「◯件」など)へ反映させる。
 *
 * バージョン履歴(DisplayDeckCodes)は SWR ではなく useSeededResource で一覧を持ち、
 * 追加・削除の結果を自分の state にだけ反映する。そのため履歴で増減させても
 * useDeckCodes の SWR キャッシュは古いままで、件数が変わらない。
 *
 * useDeckCodes は watchDeckCodeId(表示中のバージョンID)の変化でも取り直すが、
 * 表示中でないバージョンを削除したときは ID が変わらないため取り直しが起きない。
 * 増減させた側から明示的にこれを呼ぶ。
 */
export function useRevalidateDeckCodes() {
  const { mutate } = useSWRConfig();

  return useCallback(
    (deckId: string | null | undefined) => {
      if (!deckId) return;

      return mutate(deckCodesKey(deckId));
    },
    [mutate],
  );
}

/*
 * 作ったばかりのバージョンを、バージョン一覧のキャッシュへ先に足してから取り直す。
 *
 * 取り直すだけ(useRevalidateDeckCodes)だと、応答が届くまでキャッシュに新しいバージョンが無い。
 * 記録詳細は使用バージョンのスプライトをこのキャッシュから探すので、新しいバージョンを作って
 * 記録に紐付けた直後は見つからず、そのあいだだけデッキのスプライトを出してしまう
 * (新しいバージョンが元のスプライトを引き継いでいても、一度デッキのものへ切り替わって戻る)。
 *
 * 一覧は新しい順なので先頭に足す。キャッシュがまだ無いときは足さず、取得に任せる。
 */
export function useAddDeckCodeToCache() {
  const { mutate } = useSWRConfig();

  return useCallback(
    (deckId: string | null | undefined, created: DeckCodeType) => {
      if (!deckId) return;

      return mutate<DeckCodeType[]>(
        deckCodesKey(deckId),
        (current) =>
          Array.isArray(current)
            ? [created, ...current.filter((deckcode) => deckcode.id !== created.id)]
            : current,
        { revalidate: true },
      );
    },
    [mutate],
  );
}

// deckcodes（作成日時降順で取得した全バージョン）の中から、
// 指定したデッキコードの通し番号（登録が古い順で1, 2, 3...）を求める。
// deckcodesが未取得、または対象のIDが見つからない場合はnullを返す。
export function getDeckCodeVersionNumber(
  deckcodes: DeckCodeType[] | undefined,
  deckCodeId: string | null | undefined,
): number | null {
  // 配列でないもの（想定外のレスポンス）が渡ってもfindIndexで落ちないようにする。
  // ここはデッキ一覧・デッキ詳細のレンダー中に呼ばれるため、例外はページ全体を落とす。
  if (!Array.isArray(deckcodes) || !deckCodeId) return null;

  const index = deckcodes.findIndex((dc) => dc.id === deckCodeId);

  return index === -1 ? null : deckcodes.length - index;
}
