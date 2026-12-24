// @vitest-environment jsdom
import { Suspense } from "react";

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import RecordSkeletonHintProvider, {
  useAwaitedRecordSkeletonHint,
  useRecordSkeletonHint,
} from "@app/components/organisms/Record/Skeleton/RecordSkeletonHintProvider";
import {
  RecordSkeletonHint,
  prefetchRecordSkeletonHint,
  recordSkeletonHint,
  rememberRecordIfUnknown,
  rememberRecordMatchCount,
} from "@app/utils/recordSkeletonHint";

function Show({ id }: { id: string }) {
  const { hasDeck, matchCount } = useRecordSkeletonHint(id);
  return <span data-testid="hint">{`${hasDeck} ${matchCount}`}</span>;
}

const show = (id: string, hint?: RecordSkeletonHint) => {
  render(
    <RecordSkeletonHintProvider recordId={id} hint={hint}>
      <Show id={id} />
    </RecordSkeletonHintProvider>,
  );
  return screen.getByTestId("hint").textContent;
};

afterEach(cleanup);

// 覚えた内容はテストをまたいで残るので、記録IDをテストごとに変える
describe("RecordSkeletonHintProvider", () => {
  it("サーバの手がかりを骨格へ渡し、あとから描く骨格のために覚える", () => {
    expect(show("p-1", { hasDeck: false, matchCount: 5 })).toBe("false 5");
    expect(recordSkeletonHint("p-1").hasDeck).toBe(false);
    expect(recordSkeletonHint("p-1").matchCount).toBe(5);
  });

  it("このタブで覚えていることを優先する", () => {
    rememberRecordIfUnknown("p-2", { hasDeck: true });
    rememberRecordMatchCount("p-2", 0);
    expect(show("p-2", { hasDeck: false, matchCount: 5 })).toBe("true 0");
    expect(recordSkeletonHint("p-2").matchCount).toBe(0);
  });

  it("手がかりが無ければ、どちらも undefined", () => {
    expect(show("p-3")).toBe("undefined undefined");
    expect(recordSkeletonHint("p-3").hasDeck).toBeUndefined();
  });
});

describe("useAwaitedRecordSkeletonHint", () => {
  function ShowAwaited({ id }: { id: string }) {
    const { hasDeck, matchCount } = useAwaitedRecordSkeletonHint(id);
    return <span data-testid="awaited">{`${hasDeck} ${matchCount}`}</span>;
  }

  it("取りに行った手がかりが届くまで描かず、届いたらその形で描く。ほかの読み手は待たせない", async () => {
    let respond: (body: unknown) => void = () => {};
    const body = new Promise((resolve) => (respond = resolve));
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: () => body }) as Response));

    try {
      prefetchRecordSkeletonHint("w-1");
      await act(async () => {
        render(
          <>
            <Suspense fallback="待ち">
              <ShowAwaited id="w-1" />
            </Suspense>
            <Show id="w-1" />
          </>,
        );
      });
      expect(screen.queryByTestId("awaited")).toBeNull();
      expect(screen.getByTestId("hint")).toBeTruthy();

      await act(async () => respond({ hint: { hasDeck: false, matchCount: 2 } }));
      expect((await screen.findByTestId("awaited")).textContent).toBe("false 2");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("取りに行っていなければ、待たずに描く", () => {
    render(<ShowAwaited id="w-2" />);
    expect(screen.getByTestId("awaited").textContent).toBe("undefined undefined");
  });
});
