import { describe, expect, it } from "vitest";

import { SITE_ROBOTS } from "@app/utils/siteMeta";

describe("SITE_ROBOTS", () => {
  it("検索結果で大きい画像を出せるようにする", () => {
    expect(SITE_ROBOTS["max-image-preview"]).toBe("large");
  });

  it("index・follow は書かない(「見つかりません」のページの noindex と並ばないように)", () => {
    expect(SITE_ROBOTS).not.toHaveProperty("index");
    expect(SITE_ROBOTS).not.toHaveProperty("follow");
    expect(Object.keys(SITE_ROBOTS)).toEqual(["max-image-preview"]);
  });
});
