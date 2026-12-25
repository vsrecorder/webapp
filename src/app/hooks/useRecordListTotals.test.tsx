// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useRecordListTotals } from "@app/hooks/useRecordListTotals";

/*
 * 記録一覧の絞り込みのバーに出す件数。各タブの一覧が通知した件数を覚え、表示中のタブのぶんを出す。
 */

type Props = Parameters<typeof useRecordListTotals>[0];
const setup = (props: Props) => renderHook((p: Props) => useRecordListTotals(p), { initialProps: props });
const view = (result: { current: ReturnType<typeof useRecordListTotals> }) => [
  result.current.total,
  result.current.isTotalStale,
];

describe("useRecordListTotals", () => {
  it("まだ分からない間は何も出さない。通知されたら出す", () => {
    const { result } = setup({ tab: "all", filterKey: "" });
    expect(view(result)).toEqual([null, true]);

    act(() => result.current.onTotalCountChange(null, "all"));
    expect(view(result)).toEqual([null, true]);

    act(() => result.current.onTotalCountChange(12, "all"));
    expect(view(result)).toEqual([12, false]);
  });

  it("サーバで取った1ページ目の件数は、最初から出す", () => {
    expect(view(setup({ tab: "all", filterKey: "", initial: { tab: "all", total: 7 } }).result)).toEqual([7, false]);
    // 件数を返さない上流・別のタブのぶんは使わない
    expect(view(setup({ tab: "all", filterKey: "", initial: { tab: "all", total: undefined } }).result)).toEqual([
      null,
      true,
    ]);
    expect(view(setup({ tab: "official", filterKey: "", initial: { tab: "all", total: 7 } }).result)).toEqual([
      null,
      true,
    ]);
  });

  it("タブごとに覚える。読み込み中のタブでは前の件数を薄く出し、戻ったタブはそのまま出す", () => {
    const { result, rerender } = setup({ tab: "all", filterKey: "" });
    act(() => result.current.onTotalCountChange(46, "all"));

    rerender({ tab: "official", filterKey: "" });
    expect(view(result)).toEqual([46, true]);

    act(() => result.current.onTotalCountChange(36, "official"));
    expect(view(result)).toEqual([36, false]);

    rerender({ tab: "all", filterKey: "" });
    expect(view(result)).toEqual([46, false]);
  });

  it("見ていないタブの通知では、出している件数を変えない", () => {
    const { result } = setup({ tab: "all", filterKey: "" });
    act(() => result.current.onTotalCountChange(46, "all"));
    act(() => result.current.onTotalCountChange(4, "tonamel"));

    expect(view(result)).toEqual([46, false]);
  });

  it("条件が変わったら覚えていた件数を捨て、取れるまで前の件数を薄く出す", () => {
    const { result, rerender } = setup({ tab: "all", filterKey: "" });
    act(() => result.current.onTotalCountChange(46, "all"));
    act(() => result.current.onTotalCountChange(36, "official"));

    rerender({ tab: "all", filterKey: "type=4" });
    expect(view(result)).toEqual([46, true]);

    act(() => result.current.onTotalCountChange(26, "all"));
    expect(view(result)).toEqual([26, false]);

    // 前の条件で覚えた別のタブの件数は、もう出さない(読み込みを待つ)
    rerender({ tab: "official", filterKey: "type=4" });
    expect(view(result)).toEqual([26, true]);
  });

  it("同じタブの一覧を作り直したとき(読み込み中の通知)も、前の件数を薄く出す", () => {
    const { result } = setup({ tab: "all", filterKey: "" });
    act(() => result.current.onTotalCountChange(46, "all"));
    act(() => result.current.onTotalCountChange(null, "all"));

    expect(view(result)).toEqual([46, true]);
  });

  it("持ち主(デッキ)が変わったら、前の件数は薄くしても出さない", () => {
    const { result, rerender } = setup({ tab: "all", filterKey: "", ownerKey: "deck-1" });
    act(() => result.current.onTotalCountChange(14, "all"));

    rerender({ tab: "all", filterKey: "", ownerKey: "deck-2" });
    expect(view(result)).toEqual([null, true]);

    act(() => result.current.onTotalCountChange(3, "all"));
    expect(view(result)).toEqual([3, false]);
  });
});
