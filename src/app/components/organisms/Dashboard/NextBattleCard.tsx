"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Card, CardBody, useDisclosure } from "@heroui/react";
import { LuCalendarDays, LuFilePen } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";

import MyGymEventDetailModal, {
  buildRecordCreateHref,
} from "@app/components/organisms/MyGym/MyGymEventDetailModal";
import { MyGymEventRow } from "@app/components/organisms/MyGym/MyGymPanel";

import { OfficialEventType } from "@app/types/official_event";

import { ACTIVITY_NEXT_BATTLE_CARD, sendDailyActivity } from "@app/utils/dailyActivity";
import { formatNextEventDate } from "@app/utils/nextGym";

type Props = {
  // Myジムの次の予定。7日以内に無ければ null
  event: OfficialEventType | null;
  // その予定が今日か(サーバの日付で判定済み)
  isToday: boolean;
};

/*
 * 案B「次の対戦」(SECOND_WEEK_PLAN.md)。
 *
 * Myジムを登録した始めたばかりの人(記録3件未満か登録から28日以内)に、ホームの上部で
 * Myジムの次の予定を1件だけ見せる。Myジムのパネルはホームの4番目の節で、開いてすぐには
 * 目に入らない。翌週の前半に来て記録せずに帰る人が多かった(§1.4)ので、週末に対戦する理由を
 * 開いた時点で見せる。
 *
 * 当日は「今日の対戦を記録する」に変わり、イベントを選んだ状態で記録作成を開く。
 * 出す条件はサーバ側(templates/Dashboard)で判定済み。記録中のあいだは記録中カードが
 * 同じ場所に出るので、これは出ない。
 */
export default function NextBattleCard({ event, isToday }: Props) {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  // 閉じるアニメーションの間も中身を描き続けるため、開いたイベントは持ち続ける
  const [selectedEvent, setSelectedEvent] = useState<OfficialEventType | null>(null);

  const gaParamsRef = useRef({ today: isToday, has_event: event !== null });

  useEffect(() => {
    sendGAEvent("event", "next_battle_card_impression", gaParamsRef.current);
    void sendDailyActivity([ACTIVITY_NEXT_BATTLE_CARD]);
  }, []);

  function handleSelect(selected: OfficialEventType) {
    sendGAEvent("event", "next_battle_card_event_click", gaParamsRef.current);
    setSelectedEvent(selected);
    onOpen();
  }

  return (
    <>
      <Card className="border-2 border-primary bg-primary/5">
        <CardBody className="flex flex-col gap-2 p-4">
          <div className="flex h-6 items-center gap-1.5 text-xs font-bold text-primary">
            <LuCalendarDays className="h-3.5 w-3.5" />
            {event ? (
              <>
                <span>{isToday ? "今日の対戦" : "次の対戦"}</span>
                <span className="text-default-500">{formatNextEventDate(event.date)}</span>
              </>
            ) : (
              <span>次の対戦</span>
            )}
          </div>

          {event ? (
            <MyGymEventRow event={event} onSelect={handleSelect} />
          ) : (
            /* 予定の行(アイコン28px + 上下の余白)と同じ高さを取る。空のカードにはしない */
            <div className="flex h-11 items-center rounded-xl bg-default-50 px-3 text-xs text-default-500">
              Myジムの次の予定が出たら、ここに表示します
            </div>
          )}

          {event && isToday && (
            <Button
              as={Link}
              href={buildRecordCreateHref(event)}
              color="primary"
              radius="full"
              className="font-bold"
              startContent={<LuFilePen className="h-4 w-4" />}
              onPress={() =>
                sendGAEvent("event", "next_battle_card_record_click", gaParamsRef.current)
              }
            >
              今日の対戦を記録する
            </Button>
          )}
        </CardBody>
      </Card>

      <MyGymEventDetailModal isOpen={isOpen} onOpenChange={onOpenChange} event={selectedEvent} />
    </>
  );
}
