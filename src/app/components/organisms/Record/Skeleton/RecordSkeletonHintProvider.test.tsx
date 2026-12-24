// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import RecordSkeletonHintProvider, {
  useRecordSkeletonHint,
} from "@app/components/organisms/Record/Skeleton/RecordSkeletonHintProvider";
import {
  RecordSkeletonHint,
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
