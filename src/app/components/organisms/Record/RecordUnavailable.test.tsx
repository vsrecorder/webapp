// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import RecordUnavailable from "@app/components/organisms/Record/RecordUnavailable";

afterEach(cleanup);

describe("RecordUnavailable", () => {
  // 以前は「データの取得に失敗しました」と、何度押しても直らない再読み込みのボタンだった
  it("表示できない理由と、記録一覧へ戻るリンクを出す(再読み込みは出さない)", () => {
    render(<RecordUnavailable />);

    expect(screen.getByText("この記録は表示できません")).toBeTruthy();
    expect(screen.getByRole("link", { name: /記録一覧/ }).getAttribute("href")).toBe("/records");
    expect(screen.queryByRole("button", { name: /再読み込み/ })).toBeNull();
  });
});
