import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/*
 * サーバ側のコードが読む環境変数が、docker-compose.yml の webapp の environment に
 * 載っているかを確かめる。
 *
 * compose の environment は名前を 1 つずつ列挙する書き方なので、ここに無い変数は
 * 本番の .env に書いてもコンテナへ届かない。2026-11-29 まで、緊急停止用のフラグ 6 個
 * (utils/featureFlags.ts)と接続先の 2 個が載っておらず、.env で false にしても止まらなかった。
 */

const rootDir = fileURLToPath(new URL("../../..", import.meta.url));
const srcDir = join(rootDir, "src");

// 実行時に compose から受け取らなくてよい変数
const NOT_FROM_COMPOSE = new Set([
  // Node・Next が自分で決める
  "NODE_ENV",
  "NEXT_RUNTIME",
  // next.config の env でビルド時に埋め込む(実行時の環境変数ではない)
  "VSRECORDER_BUILD_VERSION",
]);

/** src 配下(テストを除く)で process.env.<名前> として読まれている名前 */
function collectServerEnvNames(): Set<string> {
  const names = new Set<string>();
  const files = readdirSync(srcDir, { recursive: true, encoding: "utf8" }).filter(
    (p) => /\.(ts|tsx)$/.test(p) && !/\.test\.(ts|tsx)$/.test(p),
  );
  for (const file of files) {
    const text = readFileSync(join(srcDir, file), "utf8");
    for (const m of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) {
      const name = m[1];
      // NEXT_PUBLIC_* はビルド時に値がコードへ埋め込まれる(Dockerfile の build-arg で渡す)
      if (name.startsWith("NEXT_PUBLIC_") || NOT_FROM_COMPOSE.has(name)) continue;
      names.add(name);
    }
  }
  return names;
}

/** docker-compose.yml の webapp の environment に並ぶ名前(`- 名前=値` の形) */
function collectComposeEnvNames(): Set<string> {
  const text = readFileSync(join(rootDir, "docker-compose.yml"), "utf8");
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^ {4}environment:\s*$/.test(l));
  expect(start, "docker-compose.yml に environment: が見つからない").toBeGreaterThanOrEqual(0);

  const names = new Set<string>();
  for (const line of lines.slice(start + 1)) {
    if (/^\s*(#.*)?$/.test(line)) continue; // 空行・コメント
    const m = line.match(/^ {6}- ([A-Z][A-Z0-9_]*)=/);
    if (!m) break; // 次のキー(volumes: など)で終わり
    names.add(m[1]);
  }
  return names;
}

describe("docker-compose.yml の environment", () => {
  it("読み取りの仕組みが壊れていない(どちらも既知の名前を拾える)", () => {
    // 正規表現が何も拾わなくなって、下のテストが素通りするのを防ぐ
    expect(collectServerEnvNames()).toContain("VSRECORDER_DOMAIN");
    expect(collectServerEnvNames()).toContain("RECORDING_NOW_ENABLED");
    expect(collectComposeEnvNames()).toContain("VSRECORDER_DOMAIN");
    expect(collectComposeEnvNames()).toContain("TZ");
  });

  it("サーバ側で読む環境変数は、すべてコンテナへ渡している", () => {
    const compose = collectComposeEnvNames();
    const missing = [...collectServerEnvNames()].filter((n) => !compose.has(n)).sort();
    expect(
      missing,
      "docker-compose.yml の webapp の environment に足してください(未設定で既定の動作になるものは ${名前:-})",
    ).toEqual([]);
  });
});
