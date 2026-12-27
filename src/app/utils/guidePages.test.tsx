// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import TemplateGuide from "@app/components/templates/Guide";

import {
  GUIDE_INDEX,
  GUIDE_PAGES,
  findGuidePage,
  guidePath,
  otherGuidePages,
} from "@app/utils/guidePages";

// 締めの入口(登録・機能へのリンク)は別のテストで見る。ここでは本文だけを描く
vi.mock("@app/components/organisms/Guide/GuideCta", () => ({ default: () => null }));
// 画面イメージの枠は HeroUI のモーダルを抱えるので、画像だけに置き換える
vi.mock("@app/components/molecules/PhoneMock", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

afterEach(cleanup);

// 未ログインでも読めるページ(本文からリンクしてよい先)
const PUBLIC_PATHS = new Set([
  "/",
  "/guide",
  ...GUIDE_PAGES.map((page) => guidePath(page.slug)),
  "/cityleague_results",
  "/deck_meta",
  "/kizuna",
]);

describe("GUIDE_PAGES", () => {
  it("slug は重ならず、URL にそのまま使える文字だけでできている", () => {
    const slugs = GUIDE_PAGES.map((page) => page.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("題名・見出し・一覧の名前は、ページどうしで重ならない", () => {
    for (const key of ["title", "h1", "navLabel", "description"] as const) {
      const values = GUIDE_PAGES.map((page) => page[key]);
      expect(new Set(values).size).toBe(values.length);
    }
  });

  // 検索結果では、題名は 30 字前後・説明は 120 字前後より先が省かれる。
  // 題名は「 | バトレコ」が付くぶんを見込み、頭の語(探されている言葉)が残る長さにとどめる
  it.each(GUIDE_PAGES)("$slug: 題名と説明が、検索結果に収まる長さ", (page) => {
    expect(page.title.length).toBeLessThanOrEqual(40);
    expect(page.title).toContain("ポケカ");
    expect(page.description.length).toBeGreaterThanOrEqual(80);
    expect(page.description.length).toBeLessThanOrEqual(130);
    expect(page.description).toContain("ポケモンカード");
  });

  it.each(GUIDE_PAGES)("$slug: 節の id は重ならず、「よくある質問」の id とも重ならない", (page) => {
    const ids = page.sections.map((section) => section.id);

    expect(ids.length).toBeGreaterThanOrEqual(3);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain("faq");
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it.each(GUIDE_PAGES)("$slug: 質問は重ならない", (page) => {
    const questions = page.faqs.map((faq) => faq.question);

    expect(questions.length).toBeGreaterThanOrEqual(3);
    expect(new Set(questions).size).toBe(questions.length);
  });

  /*
   * 本文のリンク先は、未ログインでも読めるページだけにする。検索から来た人(未ログイン)が
   * ログインの要るページ(/decks・/records など)を踏むと、ログイン画面へ飛ばされる。
   * ログイン中の人への入口(memberLink)は別で、締めの入口がログイン中にだけ出す。
   */
  it.each(GUIDE_PAGES)("$slug: 本文のリンクは、未ログインでも読めるページだけを指す", (page) => {
    const { container } = render(<TemplateGuide page={page} />);

    const hrefs = Array.from(container.querySelectorAll("a"))
      .map((anchor) => anchor.getAttribute("href") ?? "")
      .filter((href) => !href.startsWith("#"));

    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(PUBLIC_PATHS.has(href), href).toBe(true);
  });

  it.each(GUIDE_PAGES)("$slug: 画面イメージには、何の画面かの説明が付いている", (page) => {
    for (const section of page.sections) {
      for (const image of section.images ?? []) {
        expect(image.src).toMatch(/^https:\/\/.+\.png$/);
        expect(image.alt.length).toBeGreaterThan(0);
      }
    }
  });

  // 「バージョン3」のような番号つきの書き方はしない(番号は Ver.◯ と書く決まり)
  it.each(GUIDE_PAGES)("$slug: バージョンの番号を「バージョン◯」と書かない", (page) => {
    const { container } = render(<TemplateGuide page={page} />);

    expect(container.textContent).not.toMatch(/バージョン\s*[0-9０-９]/);
  });
});

describe("GUIDE_INDEX", () => {
  it("一覧のリンクは、未ログインでも読めるページだけを指す", () => {
    for (const link of GUIDE_INDEX.links) expect(PUBLIC_PATHS.has(link.href), link.href).toBe(true);
  });
});

describe("guidePath / findGuidePage / otherGuidePages", () => {
  it("slug から URL を作る", () => {
    expect(guidePath("match-record")).toBe("/guide/match-record");
  });

  it("slug からページを引く。無い slug は undefined", () => {
    expect(findGuidePage("win-rate")?.h1).toBe("ポケカの勝率・デッキ相性を管理する");
    expect(findGuidePage("no-such-page")).toBeUndefined();
    // 継承したプロパティの名前を slug と取り違えない
    expect(findGuidePage("constructor")).toBeUndefined();
  });

  it("ほかの使い方は、そのページ自身を除いた全部", () => {
    const others = otherGuidePages("app");

    expect(others).toHaveLength(GUIDE_PAGES.length - 1);
    expect(others.map((page) => page.slug)).not.toContain("app");
  });
});
