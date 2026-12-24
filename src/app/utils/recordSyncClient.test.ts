import { afterEach, describe, expect, it, vi } from "vitest";

import { RecordGetByIdResponseType } from "@app/types/record";
import { notifyRecordChanged, subscribeRecordChanges } from "@app/utils/recordSyncClient";

const record = { id: "r1", ignore_stats_flg: true } as unknown as RecordGetByIdResponseType;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("recordSyncClient", () => {
  it("変えた記録を、受け取っているカードすべてへ渡す", () => {
    const first = vi.fn();
    const second = vi.fn();
    const offFirst = subscribeRecordChanges(first);
    const offSecond = subscribeRecordChanges(second);

    notifyRecordChanged("r1", record);

    expect(first).toHaveBeenCalledWith("r1", record);
    expect(second).toHaveBeenCalledWith("r1", record);

    offFirst();
    offSecond();
  });

  it("消した記録は null で渡す", () => {
    const listener = vi.fn();
    const off = subscribeRecordChanges(listener);

    notifyRecordChanged("r1", null);

    expect(listener).toHaveBeenCalledWith("r1", null);

    off();
  });

  it("解除したカードには渡さない", () => {
    const listener = vi.fn();
    subscribeRecordChanges(listener)();

    notifyRecordChanged("r1", record);

    expect(listener).not.toHaveBeenCalled();
  });

  it("1枚のカードが失敗しても、残りのカードへ渡す", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const second = vi.fn();
    const offFirst = subscribeRecordChanges(() => {
      throw new Error("失敗");
    });
    const offSecond = subscribeRecordChanges(second);

    notifyRecordChanged("r1", record);

    expect(second).toHaveBeenCalledWith("r1", record);

    offFirst();
    offSecond();
  });
});
