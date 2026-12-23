import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/*
 * 一覧の loading.tsx が、その下の詳細ページ([id] など)に効いていないことを確かめる。
 *
 * loading.tsx は下の階層のページにも効く。一覧の直下に置くと、詳細を開いたときに一覧の骨格が
 * 先に出る(詳細側に loading.tsx があっても、先読みされるのは外側なので防げない。
 * デッキ詳細で起きていた)。一覧の page と loading は (index) などのルートグループに分ける。
 */
const APP_DIR = join(process.cwd(), "src/app");

function directoriesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => [join(dir, entry.name), ...directoriesUnder(join(dir, entry.name))]);
}

describe("loading.tsx の置き場所", () => {
  it("動的な階層([id] など)を持つディレクトリの直下には置かない", () => {
    const parents = directoriesUnder(APP_DIR).filter((dir) =>
      readdirSync(dir).some((name) => name.startsWith("[")),
    );
    expect(parents.map((dir) => relative(APP_DIR, dir))).toContain("decks");

    const misplaced = parents
      .filter((dir) => existsSync(join(dir, "loading.tsx")))
      .map((dir) => relative(APP_DIR, dir));
    expect(misplaced).toEqual([]);
  });
});
