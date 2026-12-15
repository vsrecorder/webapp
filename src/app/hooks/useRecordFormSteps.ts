"use client";

import { useEffect } from "react";

import {
  ACTIVITY_RECORD_FORM_DECK,
  ACTIVITY_RECORD_FORM_FILLED,
  ACTIVITY_RECORD_FORM_SUBMIT,
  sendDailyActivity,
} from "@app/utils/dailyActivity";

/*
 * 記録フォーム(/records/create・/records/quick)で、開いてから保存するまでのどこまで進んだかを
 * 日次の利用シグナル(user_daily_activities)で残す(engagement-weekly-2026-12-14.md §5.3)。
 *
 * 初回記録ファネル(Grafana ㊵)では「フォームを開いた」と「記録した」しか無く、フォームを開いて
 * 記録しなかった人が「入れられなかった」のか「入れたが保存しなかった」のか「保存が失敗した」のかが
 * 分からなかった。
 *
 * - filled: 必須項目がそろって保存を押せる状態になった(押せるかどうかの判定はフォームが持つ)
 * - hasDeck: 使用デッキが選ばれている(任意の項目。デッキの登録から来て最初から選ばれている場合も含む)
 *
 * どちらも「その日に一度でもそうなったか」だけを見るので、false に戻っても取り消さない。
 * 送信は sendDailyActivity が当日1回に間引く。
 */
export function useRecordFormSteps({ filled, hasDeck }: { filled: boolean; hasDeck: boolean }) {
  useEffect(() => {
    if (filled) void sendDailyActivity([ACTIVITY_RECORD_FORM_FILLED]);
  }, [filled]);

  useEffect(() => {
    if (hasDeck) void sendDailyActivity([ACTIVITY_RECORD_FORM_DECK]);
  }, [hasDeck]);
}

/*
 * 保存を押したことを残す。記録の作成を始める直前に呼ぶ(作成の成否は records と突き合わせて見る)。
 * 計測の失敗は保存の邪魔をしない(sendDailyActivity は例外を投げない)。
 */
export function markRecordFormSubmitted(): void {
  void sendDailyActivity([ACTIVITY_RECORD_FORM_SUBMIT]);
}
