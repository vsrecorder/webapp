// @vitest-environment jsdom
import { cleanup, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import RecordDetailSkeleton from "@app/components/organisms/Record/Skeleton/RecordDetailSkeleton";
import { TagType } from "@app/types/tag";

const tag = (id: string, name: string, preset = false) =>
  ({ id, name, color: "", text_color: "", preset_flg: preset }) as TagType;

afterEach(cleanup);

describe("RecordDetailSkeleton", () => {
  it("既定では「デッキ情報」の区画を出す", () => {
    const { container } = render(<RecordDetailSkeleton />);

    expect(within(container).getByText("デッキ情報")).toBeTruthy();
    expect(within(container).getByText("この記録の設定")).toBeTruthy();
  });

  it("使用デッキが未登録の記録では、実体と同じく「デッキ情報」の区画を出さない", () => {
    const { container } = render(<RecordDetailSkeleton hasDeck={false} />);

    expect(within(container).queryByText("デッキ情報")).toBeNull();
    expect(within(container).getByText("この記録の設定")).toBeTruthy();
  });

  it("バージョンの登録されていない記録では、画像の代わりに案内の大きさの箱を置く(押せない)", () => {
    const text = /使用したバージョンとして登録しよう/;
    const { container, rerender } = render(<RecordDetailSkeleton />);
    expect(within(container).queryByText(text)).toBeNull();

    rerender(<RecordDetailSkeleton hasDeckCode={false} />);
    expect(within(container).getByText("デッキ情報")).toBeTruthy();
    expect(within(container).getByText(text).closest("[inert]")).toBeTruthy();
  });

  it("集計対象外の記録でだけ、実体と同じ帯を出す", () => {
    const text = "この記録は戦績集計に含まれていません";
    const { container, rerender } = render(<RecordDetailSkeleton />);
    expect(within(container).queryByText(text)).toBeNull();

    rerender(<RecordDetailSkeleton ignoreStats />);
    expect(within(container).getByText(text)).toBeTruthy();
  });

  // 折り返しの行数は名前の長さで決まるので、本物の名前のチップを敷いて同じ大きさにする
  it("タグは、ヒーローのチップ行とタグ欄の両方に実体と同じ名前で敷く", () => {
    const { container } = render(
      <RecordDetailSkeleton tags={[tag("t1", "調整中"), tag("t2", "優勝", true)]} />,
    );

    expect(within(container).getAllByText("調整中")).toHaveLength(2);
    // 大会順位は、実体ではヒーローの右上のバッジになる(チップ行には並ばない)
    expect(within(container).getAllByText("優勝")).toHaveLength(1);
  });

  it("種別のチップは、公式イベント以外でだけ出す", () => {
    const { container, rerender } = render(<RecordDetailSkeleton />);
    expect(within(container).queryByText("自由形式")).toBeNull();

    rerender(<RecordDetailSkeleton eventKind="unofficial" />);
    expect(within(container).getByText("自由形式")).toBeTruthy();

    rerender(<RecordDetailSkeleton eventKind="tonamel" />);
    expect(within(container).getByText("Tonamel")).toBeTruthy();
  });

  it("前回の「次に試すこと」は、中身が分かっているときだけカードごと置く", () => {
    const label = "前回の「次に試すこと」";
    const { container, rerender } = render(<RecordDetailSkeleton nextTries={[]} />);
    expect(within(container).queryByText(label)).toBeNull();

    const item = {
      match_id: "m1",
      record_id: "r1",
      deck_id: "d1",
      event_date: "2026-12-20",
      opponents_deck_info: "ドラパルトex",
      victory_flg: false,
      draw_flg: false,
      pokemon_sprites: [],
      text: "ベンチを1枠あけておく",
    };
    rerender(<RecordDetailSkeleton nextTries={[item]} />);
    expect(within(container).getByText(label)).toBeTruthy();
    // 折り返しをそろえるための文。目には見せず、読み上げもしない
    const text = within(container).getByText(item.text);
    expect(text.className).toContain("invisible");
    expect(text.closest("[aria-hidden=true]")).toBeTruthy();
  });

  it("対戦の下に出る案内は、出ると分かっているときだけ、どちらか1枚を置く", () => {
    const { container, rerender } = render(<RecordDetailSkeleton nextCard={null} />);
    const gym = () => within(container).queryByTestId("next-gym-prompt-skeleton");
    const step = () => within(container).queryByTestId("next-step-card-skeleton");
    expect([gym(), step()]).toEqual([null, null]);

    rerender(<RecordDetailSkeleton nextCard={{ kind: "gym" }} />);
    expect(gym()).toBeTruthy();
    expect(step()).toBeNull();

    const view = { opponents: [], deck: null, nextTry: null, lastLostMatchId: "m1" };
    rerender(<RecordDetailSkeleton nextCard={{ kind: "step", view }} />);
    expect(gym()).toBeNull();
    expect(step()).toBeTruthy();
  });
});
