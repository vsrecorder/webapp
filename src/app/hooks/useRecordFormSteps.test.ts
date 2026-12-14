// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { markRecordFormSubmitted, useRecordFormSteps } from "@app/hooks/useRecordFormSteps";

const fetchMock = vi.fn();

// 送られたカテゴリを、送った順に平らに並べる
function sentCategories(): string[] {
  return fetchMock.mock.calls.flatMap(([, init]) => JSON.parse(String(init.body)).categories);
}

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useRecordFormSteps", () => {
  it("必須がそろっておらずデッキも無いうちは何も送らない", () => {
    renderHook(() => useRecordFormSteps({ filled: false, hasDeck: false }));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("必須がそろうと record_form_filled を送る", async () => {
    const { rerender } = renderHook((props) => useRecordFormSteps(props), {
      initialProps: { filled: false, hasDeck: false },
    });
    rerender({ filled: true, hasDeck: false });

    await vi.waitFor(() => expect(sentCategories()).toEqual(["record_form_filled"]));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/users/activity");
  });

  it("デッキが選ばれていれば、最初から選ばれていても record_form_deck を送る", async () => {
    renderHook(() => useRecordFormSteps({ filled: false, hasDeck: true }));

    await vi.waitFor(() => expect(sentCategories()).toEqual(["record_form_deck"]));
  });

  it("同じ日に二度そろっても、送るのは1回", async () => {
    const { rerender } = renderHook((props) => useRecordFormSteps(props), {
      initialProps: { filled: true, hasDeck: false },
    });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    rerender({ filled: false, hasDeck: false });
    rerender({ filled: true, hasDeck: false });
    await Promise.resolve();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("markRecordFormSubmitted", () => {
  it("record_form_submit を送る", async () => {
    markRecordFormSubmitted();

    await vi.waitFor(() => expect(sentCategories()).toEqual(["record_form_submit"]));
  });

  it("送信に失敗しても例外を投げない(保存の邪魔をしない)", async () => {
    fetchMock.mockRejectedValue(new Error("network"));

    expect(() => markRecordFormSubmitted()).not.toThrow();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });
});
