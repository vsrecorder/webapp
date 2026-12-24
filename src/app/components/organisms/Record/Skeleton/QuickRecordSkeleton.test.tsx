// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import QuickRecordSkeletonHintProvider from "@app/components/organisms/Record/Skeleton/QuickRecordSkeletonHintProvider";
import Loading from "@app/records/quick/loading";
import { QuickRecordSkeletonHint } from "@app/utils/quickRecordSkeletonHint";

const query = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query.value) }));
vi.mock("@app/components/organisms/Record/Skeleton/RecordCreateFormSkeleton", () => ({
  default: ({ tab }: { tab: string }) => <div>記録作成の骨格: {tab}</div>,
}));

// jsdom は ResizeObserver を持たない
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const show = (hint: QuickRecordSkeletonHint, search = "") => {
  query.value = search;
  render(
    <QuickRecordSkeletonHintProvider hint={hint} savedTab="tonamel">
      <Loading />
    </QuickRecordSkeletonHintProvider>,
  );
};

beforeEach(() => {
  query.value = "";
});
afterEach(cleanup);

describe("クイック記録の骨格", () => {
  it("固定の文は実物を出し、押せないようにする。デッキの無い人には使用デッキの欄を置かない", () => {
    show({ hasDeck: false, hasRecord: false });

    expect(screen.getByText("1戦目を記録しよう").closest("[inert]")).toBeTruthy();
    expect(screen.queryByText("使用デッキ")).toBeNull();
  });

  it("デッキのある人には、使用デッキの欄を置く", () => {
    show({ hasDeck: true, hasRecord: false });

    expect(screen.getByText("使用デッキ")).toBeTruthy();
    expect(screen.queryByText("使用デッキ・選択済み")).toBeNull();
  });

  it("デッキを引き継いで開くときは、手がかりが無くても選択済みの枠を置く", () => {
    show({}, "deck_id=d1&deck_name=サーナイト");

    expect(screen.getByText("使用デッキ・選択済み")).toBeTruthy();
    expect(screen.getByText("サーナイト").closest(".invisible")).toBeTruthy();
  });

  it("すでに記録のある人には、行き先の記録作成の骨格を最後に選んだタブの形で出す", () => {
    show({ hasDeck: true, hasRecord: true });

    expect(screen.getByText(/記録作成の骨格/).textContent).toContain("tonamel");
    expect(screen.queryByText("1戦目を記録しよう")).toBeNull();
  });

  it("記録作成の骨格は、URL でタブを名指しされたらその形にする", () => {
    show({ hasRecord: true }, "event_type=unofficial");

    expect(screen.getByText(/記録作成の骨格/).textContent).toContain("unofficial");
  });
});
