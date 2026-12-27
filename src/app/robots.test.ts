import { afterEach, beforeEach, describe, expect, it } from "vitest";

import robots from "./robots";

type Rule = { userAgent?: string | string[]; allow?: string | string[]; disallow?: string | string[] };

const rules = (): Rule[] => {
  const value = robots().rules;
  return Array.isArray(value) ? value : [value];
};

const agentsOf = (rule: Rule): string[] => [rule.userAgent ?? []].flat();

const ruleFor = (userAgent: string): Rule | undefined =>
  rules().find((rule) => agentsOf(rule).includes(userAgent));

describe("robots.txt", () => {
  const original = process.env.VSRECORDER_DOMAIN;

  beforeEach(() => {
    process.env.VSRECORDER_DOMAIN = "vsrecorder.mobi";
  });

  afterEach(() => {
    process.env.VSRECORDER_DOMAIN = original;
  });

  it("載っていないクローラは全て不許可にする", () => {
    expect(ruleFor("*")).toEqual({ userAgent: "*", disallow: "/" });
    expect(robots().sitemap).toBe("https://vsrecorder.mobi/sitemap.xml");
  });

  it.each([
    "OAI-SearchBot",
    "ChatGPT-User",
    "PerplexityBot",
    "Perplexity-User",
    "Claude-SearchBot",
    "Claude-User",
  ])("AI 検索の %s は、検索エンジンと同じ範囲で許可する", (userAgent) => {
    const rule = ruleFor(userAgent);

    expect(rule?.allow).toBe("/");
    // ログイン後のページや API は、検索エンジンと同じく読ませない
    expect(rule?.disallow).toEqual(ruleFor("Googlebot")?.disallow);
    expect(rule?.disallow).toContain("/api/");
    expect(rule?.disallow).toContain("/records");
  });

  // 検索に出すことと、学習に使わせることは別の判断。学習用は "*" のまま不許可にしておく
  it.each(["GPTBot", "ClaudeBot", "Google-Extended", "CCBot", "meta-externalagent", "Bytespider"])(
    "学習用の %s は載せない",
    (userAgent) => {
      expect(ruleFor(userAgent)).toBeUndefined();
    },
  );
});
