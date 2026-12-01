import { describe, expect, it } from "vitest";

import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";

import config from "../../../../next.config";

/*
 * 作業機専用のページ（page.dev.tsx）は、本番のビルドでページにしてはいけない
 * （本番に管理者用・調査用のページを設けない方針。next.config.ts の pageExtensions）。
 */
describe("pageExtensions", () => {
  it("本番のビルド・本番のサーバでは dev.tsx をページの拡張子にしない", () => {
    for (const phase of [PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER]) {
      const extensions = config(phase).pageExtensions ?? [];
      expect(extensions).not.toContain("dev.tsx");
      expect(extensions).toEqual(["tsx", "ts", "jsx", "js"]);
    }
  });

  it("開発サーバでは dev.tsx もページの拡張子にする", () => {
    expect(config(PHASE_DEVELOPMENT_SERVER).pageExtensions).toContain("dev.tsx");
  });
});
