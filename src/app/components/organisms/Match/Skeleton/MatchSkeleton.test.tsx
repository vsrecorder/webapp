// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import MatchSkeleton from "@app/components/organisms/Match/Skeleton/MatchSkeleton";

function rowCount(matchCount?: number) {
  const { container } = render(
    <MatchSkeleton
      enableCreateMatchModalButton
      enableUpdateMatchModalButton
      flat
      matchCount={matchCount}
    />,
  );
  return container.querySelectorAll('[class*="h-[62px]"]').length;
}

describe("MatchSkeleton", () => {
  it("件数が分からないときは3行", () => {
    expect(rowCount()).toBe(3);
  });

  it("件数が分かっていれば、その数の行にする", () => {
    expect(rowCount(1)).toBe(1);
    expect(rowCount(5)).toBe(5);
  });

  it("0件は、実体の空状態と高さがそろう3行のまま", () => {
    expect(rowCount(0)).toBe(3);
  });
});
