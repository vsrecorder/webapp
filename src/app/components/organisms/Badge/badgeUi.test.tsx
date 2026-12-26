// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { BadgeTile, BadgeTileSkeleton } from "@app/components/organisms/Badge/badgeUi";

import { UserBadgeType } from "@app/types/badge";

const badge = (over: Partial<UserBadgeType> = {}): UserBadgeType => ({
  id: "b1",
  code: "record_count_1",
  category: "milestone",
  name: "駆け出しユーザー",
  description: "記録を1件作成する",
  icon_key: "medal",
  criteria_type: "record_count",
  criteria_value: 30,
  achieved: false,
  current_value: 16,
  ...over,
});

/*
 * バッジの名前は「駆け出し／ユーザー」の2行で見せる。
 *
 * 各行は4文字(44px)要る。タイルの左右の余白が 12px だった頃は、4列に並ぶと内側が
 * 44px に届かず「駆け出／し／ユーザ／ー」の4行に割れていた。寸法は jsdom では測れないので、
 * 余白の指定と、骨格が同じ余白を使っていること(ずれると高さが合わない)を確かめる。
 */
describe("BadgeTile", () => {
  afterEach(cleanup);

  it("名前を決まった位置で2行に分ける", () => {
    render(<BadgeTile badge={badge()} onSelect={() => {}} />);
    const tile = screen.getByRole("button", { name: "駆け出しユーザーの詳細を見る" });
    const name = tile.querySelector("span")!;
    expect(name.querySelectorAll("br")).toHaveLength(1);
    expect(name.textContent).toBe("駆け出しユーザー");
  });

  it("左右の余白は 4px に詰める(12px に戻すと名前が4行に割れる)", () => {
    render(<BadgeTile badge={badge()} onSelect={() => {}} />);
    const classes = screen
      .getByRole("button", { name: "駆け出しユーザーの詳細を見る" })
      .className.split(/\s+/);
    expect(classes).toContain("px-1");
    expect(classes).toContain("py-3");
    expect(classes).not.toContain("p-3");
  });

  it("骨格も同じ余白にする", () => {
    const { container } = render(<BadgeTileSkeleton />);
    const classes = (container.firstElementChild as HTMLElement).className.split(/\s+/);
    expect(classes).toContain("px-1");
    expect(classes).toContain("py-3");
    expect(classes).not.toContain("p-3");
  });
});
