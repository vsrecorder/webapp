// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import RecordCardBase from "@app/components/organisms/Record/RecordCardBase";

// jsdom は ResizeObserver を持たない。イベント名を流す ScrollingText が使う
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

type Props = React.ComponentProps<typeof RecordCardBase>;

function renderCard(overrides: Partial<Props> = {}) {
  const onClick = vi.fn();
  const view = render(
    <RecordCardBase
      cardId="record-card-r1"
      onClick={onClick}
      accentColorClass="bg-default-400"
      date="2026/09/24(木)"
      title="テストイベント"
      loadingTitle={false}
      icon={<span />}
      deckName="リザードンex"
      loadingDeck={false}
      loadingMatches={false}
      regulationId={1}
      {...overrides}
    />,
  );
  return { ...view, onClick };
}

describe("RecordCardBase の勝敗バッジ", () => {
  afterEach(() => cleanup());

  it("対戦が0件なら「対戦なし」を出す", () => {
    renderCard({ winCount: 0, lossCount: 0, drawCount: 0 });

    expect(screen.getByText("対戦なし")).toBeTruthy();
    expect(screen.queryByLabelText("対戦結果を再読み込みする")).toBeNull();
  });

  it("勝敗があれば勝敗数を出す", () => {
    renderCard({ winCount: 2, lossCount: 1, drawCount: 0 });

    expect(screen.getByText(/2勝/)).toBeTruthy();
    expect(screen.queryByText("対戦なし")).toBeNull();
  });

  it("取得に失敗したら「対戦なし」ではなく取り直しを出す", () => {
    // 0勝0敗として描くと、対戦を持つ記録に「対戦なし」と言うことになる
    renderCard({ matchesError: true, onRetryMatches: vi.fn() });

    expect(screen.queryByText("対戦なし")).toBeNull();
    expect(screen.getByLabelText("対戦結果を再読み込みする")).toBeTruthy();
  });

  it("取り直しを押しても、カード(記録モーダル)は開かない", () => {
    const onRetryMatches = vi.fn();
    const { onClick } = renderCard({ matchesError: true, onRetryMatches });

    fireEvent.click(screen.getByLabelText("対戦結果を再読み込みする"));

    expect(onRetryMatches).toHaveBeenCalledTimes(1);
    // カード全体が onClick を持つため、伝播を止めないとモーダルが開いてしまう
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("RecordCardBase のタグの列", () => {
  afterEach(() => cleanup());

  it("横にだけ送れる列にする(縦のスクロールの箱にしない)", () => {
    // overflow-x-auto だけだと overflow-y も auto に計算され、iOS ではタグが横にあふれている間、
    // 縦のフリックをこの列が受け取ってタグが上下に跳ねる(デッキの記録一覧モーダルで報告)
    renderCard({
      tags: [
        { id: "t1", created_at: new Date(0), name: "テスト1", color: "", text_color: "" },
        { id: "t2", created_at: new Date(0), name: "テスト2", color: "", text_color: "" },
      ] as Props["tags"],
    });

    const row = screen.getByText("テスト1").closest<HTMLElement>("[class*='overflow-x-auto']");
    expect(row).toBeTruthy();
    expect(row!.className).toContain("overflow-y-hidden");
    expect(row!.className).toContain("overscroll-x-contain");
    // 列の上から始めた縦の動きは外の一覧へ渡す(モーダルの中の contain を縦だけ auto に戻す)
    expect(row!.className).toContain("overscroll-y-auto");
  });

  it("カードの本体は縦の動きだけをスクロールに使う(モーダルの中で一覧が左右に跳ねない)", () => {
    // touch-action はスクロールの箱(HeroUI の CardBody は overflow-y-auto)で初期値に戻るので、
    // モーダルの本文だけでなくカードの本体にも要る
    renderCard();

    const body = screen.getByText("リザードンex").closest<HTMLElement>("[class*='touch-pan-y']");
    expect(body).toBeTruthy();
    expect(body!.className).toContain("overflow-y-auto");
  });
});
