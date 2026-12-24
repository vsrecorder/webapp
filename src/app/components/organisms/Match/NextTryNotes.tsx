"use client";

import { useEffect, useRef } from "react";
import { Card, CardBody } from "@heroui/react";
import { LuListChecks } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";

import NextTryList from "@app/components/molecules/NextTryList";
import BoardPanel from "@app/components/organisms/Record/BoardPanel";

import { MatchNextTryType } from "@app/types/match_next_try";
import { useRecordNextTries } from "@app/hooks/useRecordNextTries";

/*
 * カードの見た目。記録詳細の骨格(RecordDetailSkeleton)と共有する。
 * 高さはメモの長さで変わるので、骨格も中身を渡して同じ折り返しにする(skeleton)。
 */
export function NextTryNotesCard({
  items,
  skeleton = false,
}: {
  items: MatchNextTryType[];
  skeleton?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <Card shadow="sm" className="w-full overflow-hidden">
      <CardBody className="p-0">
        <BoardPanel
          icon={<LuListChecks />}
          label="前回の「次に試すこと」"
          help="同じデッキの対戦メモ(直近30日)に「次に試すこと：」と書いた行を、新しい順に出しています。"
        >
          <NextTryList items={items} skeleton={skeleton} />
        </BoardPanel>
      </CardBody>
    </Card>
  );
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
 * 出す記録の条件は utils/nextTries の showsNextTries。
 * 呼び出し側(DisplayRecordById)は本人の記録でしか描かれない。
 */
export default function NextTryNotes({ recordId, deckId, eventDate }: Props) {
  const items = useRecordNextTries({ recordId, deckId, eventDate });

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

  return <NextTryNotesCard items={items} />;
}
