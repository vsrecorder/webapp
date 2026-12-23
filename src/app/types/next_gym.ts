import { OfficialEventType } from "@app/types/official_event";
import { ShopType } from "@app/types/shop";

/*
 * 記録の詳細画面に案A「次はどこで対戦する？」を出すかと、その中身
 * (GET /api/users/next_gym_prompt。SECOND_WEEK_PLAN.md 案A)。
 */
export type NextGymPromptResponseType =
  | { show: false }
  | {
      show: true;
      // どの記録を受けた案内か(× で閉じたらこのIDを覚え、次の記録まで出さない)
      record_id: string;
      // 記録のイベントから分かったお店。分からなければ null
      shop: Pick<ShopType, "id" | "name"> | null;
      // そのお店の次の予定(2週間以内)。無ければ null
      next_event: OfficialEventType | null;
    };
