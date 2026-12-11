import { afterEach, describe, expect, it, vi } from "vitest";

import { timeoutSignal } from "@app/utils/timeoutSignal";

const nativeTimeout = AbortSignal.timeout;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Object.defineProperty(AbortSignal, "timeout", { configurable: true, writable: true, value: nativeTimeout });
});

describe("timeoutSignal", () => {
  it("AbortSignal.timeout があれば、それを使う", () => {
    const native = new AbortController().signal;
    const spy = vi.spyOn(AbortSignal, "timeout").mockReturnValue(native);

    expect(timeoutSignal(15_000)).toBe(native);
    expect(spy).toHaveBeenCalledWith(15_000);
  });

  it("AbortSignal.timeout が無いブラウザ(Safari 15 以前)でも、上限で止まる信号を返す", () => {
    vi.useFakeTimers();
    // 無いブラウザを再現する
    Object.defineProperty(AbortSignal, "timeout", { configurable: true, writable: true, value: undefined });

    const signal = timeoutSignal(15_000);

    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal.aborted).toBe(false);

    vi.advanceTimersByTime(14_999);
    expect(signal.aborted).toBe(false);

    vi.advanceTimersByTime(1);
    expect(signal.aborted).toBe(true);
    // errorMessageOf が「応答がありませんでした」と伝えられる名前にする
    expect((signal.reason as { name: string }).name).toBe("TimeoutError");
  });
});
