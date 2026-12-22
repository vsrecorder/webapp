"use client";

import { useEffect, useRef } from "react";
import useSWR from "swr";
import { Card, CardBody } from "@heroui/react";
import { LuListChecks } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";

import NextTryList from "@app/components/molecules/NextTryList";
import BoardPanel from "@app/components/organisms/Record/BoardPanel";

import { MatchNextTryType, parseMatchNextTries } from "@app/types/match_next_try";
import { toJSTDateString } from "@app/utils/date";
import { useTodayJST } from "@app/hooks/useTodayJST";

export const NEXT_TRY_NOTES_LIMIT = 3;

// 補助の表示なので、失敗・形違いは「無い」として何も出さない(詳細ページを壊さない)
async function fetchNextTries(url: string): Promise<MatchNextTryType[] | null> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  const body: unknown = await res.json().catch(() => null);
  return parseMatchNextTries(body);
}

type Props = {
  recordId: string;
  // 記録の使用デッキ。未登録(空)なら何も出さない
  deckId: string;
  // 記録の開催日(API の形のまま)
  eventDate: string;
};

/*
 * 記録の詳細ページで、同じデッキの対戦メモに書いた「次に試すこと：」を見せる
 * (2026-12-22、運営者の依頼。大会の前に記録を作ってから見返せるように)。
 *
 * 出すのは開催日が今日以降の記録だけ。これから・いま出る大会の記録で見返すためのもので、
 * 過去の記録に「その後に書いたメモ」が並ぶと、どの時点の話か分からなくなる。
 * この記録で書いたメモは除く(「前回の」ではないため)。
 * 呼び出し側(DisplayRecordById)は本人の記録でしか描かれない。
 */
export default function NextTryNotes({ recordId, deckId, eventDate }: Props) {
  // サーバ描画とハイドレーションでは "" になるので、そのあいだは出さない
  const today = useTodayJST();
  const upcoming = today !== "" && toJSTDateString(eventDate) >= today;

  const key =
    deckId && upcoming
      ? `/api/matches/next_tries?${new URLSearchParams({
          deck_id: deckId,
          exclude_record_id: recordId,
          limit: String(NEXT_TRY_NOTES_LIMIT),
        })}`
      : null;

  const { data } = useSWR(key, fetchNextTries, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });

  const items = key && data ? data : [];

  // 記録ごとに1回だけ数える
  const sentFor = useRef<string | null>(null);
  useEffect(() => {
    if (items.length === 0 || sentFor.current === recordId) return;
    sentFor.current = recordId;
    sendGAEvent("event", "next_try_notes_impression", {
      place: "record_detail",
      count: items.length,
    });
  }, [recordId, items.length]);

  if (items.length === 0) return null;

  return (
    <Card shadow="sm" className="w-full overflow-hidden">
      <CardBody className="p-0">
        <BoardPanel
          icon={<LuListChecks />}
          label="前回の「次に試すこと」"
          help="同じデッキの対戦メモ(直近30日)に「次に試すこと：」と書いた行を、新しい順に出しています。"
        >
          <NextTryList items={items} />
        </BoardPanel>
      </CardBody>
    </Card>
  );
}
