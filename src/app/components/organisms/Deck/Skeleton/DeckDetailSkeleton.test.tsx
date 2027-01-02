// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DeckDetailSkeleton from "@app/components/organisms/Deck/Skeleton/DeckDetailSkeleton";
import DeckSkeletonHintProvider from "@app/components/organisms/Deck/Skeleton/DeckSkeletonHintProvider";
import DeckValueMeter from "@app/components/organisms/Deck/DeckValueMeter";
import DeckUsageStatPanel from "@app/components/organisms/Deck/DeckUsageStatPanel";

import { DeckUsageItemType } from "@app/types/deck_usage_stat";
import { TagType } from "@app/types/tag";
import { DeckSkeletonHint } from "@app/utils/deckSkeletonHint";

const sendGAEvent = vi.hoisted(() => vi.fn());
vi.mock("@next/third-parties/google", () => ({ sendGAEvent }));
vi.mock("@app/components/molecules/PinnedBar", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
// カード構成の骨格(タブの幅を ResizeObserver で測る)は、ここで見る対象ではない
vi.mock("@app/components/organisms/Deck/DeckCardDetailRow", () => ({
  DeckCardDetailRowSkeleton: () => <div>カード構成</div>,
}));

const STAT: DeckUsageItemType = {
  deck_id: "d1",
  name: "デッキ",
  count: 3,
  usage_rate: 1,
  wins: 2,
  losses: 1,
  win_rate: 2 / 3,
  game_count: 3,
  go_first_count: 2,
  go_second_count: 1,
  go_first_rate: 2 / 3,
  go_first_wins: 1,
  go_first_win_rate: 0.5,
  go_second_wins: 1,
  go_second_win_rate: 1,
  ignored_count: 1,
  default_match_count: 1,
  ignored_match_count: 2,
  pokemon_sprites: [],
};

function renderSkeleton(hint?: DeckSkeletonHint) {
  return render(
    <DeckSkeletonHintProvider hint={hint}>
      <DeckDetailSkeleton valueMeterEnabled />
    </DeckSkeletonHintProvider>,
  );
}

// 文が目に見える形で出ているか(棒の下に敷いた文は invisible の中にある)
function isShown(text: RegExp | string) {
  return screen.queryAllByText(text).some((element) => !element.closest(".invisible, [inert]"));
}

const texts = (root: Element) => (root.textContent ?? "").replace(/\s+/g, "");

beforeEach(() => sendGAEvent.mockClear());
afterEach(cleanup);

describe("DeckDetailSkeleton", () => {
  it("手がかりが無ければ、記録もデッキコードもあるデッキの形にする", () => {
    renderSkeleton();

    expect(screen.getByText("きずな")).toBeTruthy();
    expect(screen.getByText("カード構成")).toBeTruthy();
    expect(screen.queryByText("価値メーター")).toBeNull();
    expect(screen.queryByText("アーカイブ済み")).toBeNull();
  });

  it("戦績の欄と価値メーターは、実体と同じ文を見えない形で敷く", () => {
    const { container } = renderSkeleton({ usage: STAT, envWinRate: 0.55, kizunaLevel: 42 });
    const skeleton = texts(container);

    const panel = render(<DeckUsageStatPanel stat={STAT} />);
    // 勝率リングの中の文字だけは、骨格では円で置き換える
    expect(skeleton).toContain(texts(panel.container).replace("66.7%勝率", ""));

    const meter = render(
      <DeckValueMeter count={STAT.count} winRate={STAT.win_rate} envWinRate={0.55} />,
    );
    expect(skeleton).toContain(texts(meter.container));
  });

  it("戦績の数字や「記録が無い」の文は、骨格では読める形で出さない", () => {
    const { unmount } = renderSkeleton({ usage: STAT, envWinRate: 0.55 });
    // 対戦・勝ち・負けの数字は、読み上げにも出さない
    expect(screen.queryByLabelText("3戦 2勝 1敗")).toBeNull();
    expect(isShown("3")).toBe(false);
    expect(isShown(/まだ対戦数が少ないので/)).toBe(false);
    unmount();

    renderSkeleton({ usage: null, envWinRate: null });
    expect(screen.getByText("まだ対戦記録がありません")).toBeTruthy();
    expect(isShown("まだ対戦記録がありません")).toBe(false);
  });

  it("骨格の価値メーターは、表示の計測を送らない", () => {
    renderSkeleton({ usage: STAT, envWinRate: 0.55 });
    expect(sendGAEvent).not.toHaveBeenCalled();
  });

  it("環境平均だけが分からないときも、対戦数に合った形(メーター)にする", () => {
    renderSkeleton({ usage: STAT });
    expect(screen.getByText("価値メーター")).toBeTruthy();
    expect(screen.getByText("同デッキの環境平均勝率")).toBeTruthy();
  });

  it("きずなの付いていないデッキでは、きずなの欄を置かない", () => {
    renderSkeleton({ kizunaLevel: null });
    expect(screen.queryByText("きずな")).toBeNull();
  });

  it("デッキコードの無いデッキでは、案内の大きさの箱だけを置く(押せない)", () => {
    renderSkeleton({ hasDeckCode: false, isArchived: false });
    expect(screen.queryByText("カード構成")).toBeNull();
    expect(screen.getByText("デッキのバージョンを作成しよう").closest("[inert]")).toBeTruthy();
  });

  it("デッキ名が分かっていれば見えない形で敷き、操作のボタンは置かない", () => {
    renderSkeleton({ name: "とても長い名前のデッキ" });
    expect(screen.getByText("とても長い名前のデッキ")).toBeTruthy();
    expect(isShown("とても長い名前のデッキ")).toBe(false);
    expect(screen.queryByText("記録する")).toBeNull();
    expect(screen.queryByText("新バージョン")).toBeNull();
    expect(screen.queryByText(/ページのURL/)).toBeNull();
  });

  it("バージョンのあるデッキでは、「デッキ」の見出しの下に最新バージョンの形を置く", () => {
    renderSkeleton({ hasDeckCode: true });
    expect(screen.getByText("デッキ")).toBeTruthy();
    expect(screen.getByText("カード構成")).toBeTruthy();
    expect(screen.queryByText("最新のデッキ")).toBeNull();
  });

  it("新しいバージョンを作るボタンの場所を取り(押せない)、アーカイブ済みなら置かない", () => {
    const { unmount } = renderSkeleton({ hasDeckCode: true });
    expect(screen.getByText("このバージョンから新しく作成").closest("[inert]")).toBeTruthy();
    unmount();

    renderSkeleton({ hasDeckCode: true, isArchived: true });
    expect(screen.queryByText("このバージョンから新しく作成")).toBeNull();
  });

  it("アーカイブ済みのデッキでは、登録日の横のチップと、別の案内の形にする", () => {
    renderSkeleton({ createdAt: "2026-12-01T00:00:00Z", isArchived: true, hasDeckCode: false });
    expect(screen.getByText("アーカイブ済み")).toBeTruthy();
    expect(screen.getByText("バージョンがありません")).toBeTruthy();
  });

  it("最新バージョンのメモ・タグ・1つ前からの変更は、あると分かっているときだけ置く", () => {
    const { unmount } = renderSkeleton({ hasDeckCode: true });
    expect(screen.queryByText("メモ")).toBeNull();
    expect(screen.queryByText(/からの変更/)).toBeNull();
    unmount();

    renderSkeleton({
      hasDeckCode: true,
      versionMemo: "2枚入れ替え",
      versionTags: [{ id: "t1", name: "調整中" } as TagType],
      previousVersionNo: 2,
    });
    expect(screen.getByText("Ver.2 からの変更")).toBeTruthy();
    expect(isShown("2枚入れ替え")).toBe(false);
    expect(screen.getByText("調整中")).toBeTruthy();
  });
});
