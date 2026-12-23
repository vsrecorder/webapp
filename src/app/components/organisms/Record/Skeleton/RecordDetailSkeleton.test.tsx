// @vitest-environment jsdom
import { render, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import RecordDetailSkeleton from "@app/components/organisms/Record/Skeleton/RecordDetailSkeleton";

describe("RecordDetailSkeleton", () => {
  it("既定では「デッキ情報」の区画を出す", () => {
    const { container } = render(<RecordDetailSkeleton />);

    expect(within(container).getByText("デッキ情報")).toBeTruthy();
    expect(within(container).getByText("この記録の設定")).toBeTruthy();
  });

  it("使用デッキが未登録の記録では、実体と同じく「デッキ情報」の区画を出さない", () => {
    const { container } = render(<RecordDetailSkeleton hasDeck={false} />);

    expect(within(container).queryByText("デッキ情報")).toBeNull();
    expect(within(container).getByText("この記録の設定")).toBeTruthy();
  });
});
