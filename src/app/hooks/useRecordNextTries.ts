"use client";

import { useEffect } from "react";
import useSWR from "swr";

import { useRecordSkeletonHint } from "@app/components/organisms/Record/Skeleton/RecordSkeletonHintProvider";
import { MatchNextTryType } from "@app/types/match_next_try";
import { useTodayJST } from "@app/hooks/useTodayJST";
import { fetchNextTries, nextTriesQuery, showsNextTries } from "@app/utils/nextTries";
import { rememberRecordNextTries } from "@app/utils/recordSkeletonHint";

type Params = {
  recordId: string;
  // 記録の使用デッキ。未登録(空)なら取らない
  deckId: string;
  // 記録の開催日(API の形のまま)
  eventDate: string;
};

/*
 * 記録の詳細ページに出す、前回の「次に試すこと」。出さない記録・無いときは空。
 *
 * 骨格を出したときに分かっていた分(サーバ・手前の画面で取ったもの)があれば、取り直しが
 * 終わるまでそれを返す。待つあいだ空にすると、骨格にあったカードがいったん消えてまた出る。
 */
export function useRecordNextTries({ recordId, deckId, eventDate }: Params): MatchNextTryType[] {
  // サーバ描画とハイドレーションでは "" になるので、そのあいだは出さない
  const today = useTodayJST();
  const shows = today !== "" && showsNextTries({ deckId, eventDate }, today);

  const { data } = useSWR(
    shows ? `/api/matches/next_tries?${nextTriesQuery(deckId, recordId)}` : null,
    fetchNextTries,
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );

  // 使用デッキを変えた直後は前のデッキの分なので、いまのデッキのものだけを使う
  const known = useRecordSkeletonHint(recordId).nextTries?.filter((t) => t.deck_id === deckId);

  // 次にこの記録を開くときの骨格の手がかりにする。出さない記録になったら「無い」と覚え直す
  useEffect(() => {
    if (today === "") return;
    if (!shows) rememberRecordNextTries(recordId, []);
    else if (data) rememberRecordNextTries(recordId, data);
  }, [today, shows, recordId, data]);

  return shows ? (data ?? known ?? []) : [];
}
