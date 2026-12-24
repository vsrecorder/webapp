import { describe, expect, it } from "vitest";

import { withinLimit } from "@app/utils/withinLimit";

describe("withinLimit", () => {
  it("間に合えばその値、失敗したら undefined", async () => {
    const { signal } = new AbortController();

    expect(await withinLimit(Promise.resolve(1), signal)).toBe(1);
    expect(await withinLimit(Promise.reject(new Error("down")), signal)).toBeUndefined();
  });

  it("終わらないものは、時間切れで打ち切る", async () => {
    const never = new Promise<number>(() => {});
    const controller = new AbortController();
    const result = withinLimit(never, controller.signal);
    controller.abort();

    expect(await result).toBeUndefined();
    expect(await withinLimit(never, controller.signal)).toBeUndefined();
  });
});
