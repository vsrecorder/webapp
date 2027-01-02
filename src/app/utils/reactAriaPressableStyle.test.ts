import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  REACT_ARIA_PRESSABLE_ATTRIBUTE,
  REACT_ARIA_PRESSABLE_DECLARATION,
  REACT_ARIA_PRESSABLE_STYLE_ID,
} from "./reactAriaPressableStyle";

/*
 * globals.css が持つ写しと、入っている react-aria(usePress)が実行時に差し込む中身を突き合わせる。
 * react-aria の版が上がって id・属性・宣言のどれかが変わったら、ここが落ちて知らせる
 * (そのままにすると、差し込みが復活するか、古い規則が残る)。
 */

const ROOT = process.cwd();

// 入っている @react-aria/interactions の usePress をすべて読む(pnpm は版ごとに別の場所へ入れる)
function readInstalledUsePressSources(): string[] {
  const store = path.join(ROOT, "node_modules", ".pnpm");

  return readdirSync(store)
    .filter((name) => name.startsWith("@react-aria+interactions@"))
    .map((name) =>
      readFileSync(
        path.join(store, name, "node_modules", "@react-aria", "interactions", "dist", "usePress.mjs"),
        "utf8",
      ),
    );
}

// 空白の違いを無視して比べる
function squash(text: string): string {
  return text.replace(/\s+/g, "");
}

describe("react-aria の押せる部品のスタイル", () => {
  const sources = readInstalledUsePressSources();
  const css = readFileSync(path.join(ROOT, "src", "app", "globals.css"), "utf8");

  it("react-aria が入っている", () => {
    expect(sources.length).toBeGreaterThan(0);
  });

  it("id・属性・宣言が、入っている react-aria と同じ", () => {
    for (const source of sources) {
      expect(source).toContain(`'${REACT_ARIA_PRESSABLE_STYLE_ID}'`);
      expect(source).toContain(`'${REACT_ARIA_PRESSABLE_ATTRIBUTE}'`);
      expect(source).toContain(REACT_ARIA_PRESSABLE_DECLARATION);
      // この id の要素があれば差し込まない、という作りのままか
      expect(squash(source)).toMatch(/getElementById\([^)]*STYLE_ID\)\)return;/);
    }
  });

  it("react-aria が差し込む規則は、属性 1 つに宣言 1 つだけ", () => {
    for (const source of sources) {
      const injected = source.match(/style\.textContent = `([^`]*)`/)?.[1] ?? "";

      expect(squash(injected)).toMatch(/^@layer\{\[\$\{[^}]+\}\]\{touch-action:pan-xpan-ypinch-zoom;\}\}$/);
    }
  });

  it("globals.css が同じ規則を持ち、レイヤーを最初に宣言している", () => {
    expect(squash(css)).toContain(
      squash(
        `@layer react-aria-pressable { [${REACT_ARIA_PRESSABLE_ATTRIBUTE}] { ${REACT_ARIA_PRESSABLE_DECLARATION} } }`,
      ),
    );

    // コメントを除いた最初の文が、レイヤーの宣言であること(Tailwind のレイヤーより弱くするため)
    const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "").trimStart();
    expect(withoutComments.startsWith("@layer react-aria-pressable;")).toBe(true);
  });
});
