// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import TemplateGuide from "@app/components/templates/Guide";
import TemplateGuideIndex from "@app/components/templates/GuideIndex";

import { GUIDE_PAGES, findGuidePage } from "@app/utils/guidePages";

vi.mock("@app/components/organisms/Guide/GuideCta", () => ({
  default: ({ placement, memberHref }: { placement: string; memberHref: string }) => (
    <div data-testid="guide-cta" data-placement={placement} data-member-href={memberHref} />
  ),
}));
vi.mock("@app/components/molecules/PhoneMock", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

afterEach(cleanup);

const page = findGuidePage("match-record")!;

describe("TemplateGuide", () => {
  it("見出し(h1)は 1 つで、節は h2、質問は h3 で出す", () => {
    render(<TemplateGuide page={page} />);

    const h1 = screen.getAllByRole("heading", { level: 1 });
    expect(h1).toHaveLength(1);
    expect(h1[0].textContent).toBe("ポケカの対戦記録のつけ方");

    const h2 = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(h2).toEqual([
      ...page.sections.map((section) => section.heading),
      "よくある質問",
      "ほかの使い方",
    ]);

    const h3 = screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
    expect(h3).toEqual(page.faqs.map((faq) => faq.question));
  });

  it("目次のリンクは、どれもページの中にある節へ飛ぶ", () => {
    const { container } = render(<TemplateGuide page={page} />);

    const toc = screen.getByRole("navigation", { name: "このページの内容" });
    const targets = within(toc)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href")!);

    expect(targets).toEqual([...page.sections.map((section) => `#${section.id}`), "#faq"]);
    for (const target of targets) {
      expect(container.querySelector(`section${target}`), target).not.toBeNull();
    }
  });

  it("パンくずを、画面と構造化データの両方に出す", () => {
    const { container } = render(<TemplateGuide page={page} />);

    const crumbs = within(screen.getByRole("navigation", { name: "パンくず" }))
      .getAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")]);
    expect(crumbs).toEqual([
      ["バトレコ", "/"],
      ["使い方", "/guide"],
    ]);

    const jsonLd = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')!.textContent!,
    );
    expect(jsonLd["@type"]).toBe("BreadcrumbList");
    expect(
      jsonLd.itemListElement.map((item: { name: string; item: string }) => [
        item.name,
        new URL(item.item).pathname,
      ]),
    ).toEqual([
      ["バトレコ", "/"],
      ["使い方", "/guide"],
      ["対戦記録のつけ方", "/guide/match-record"],
    ]);
  });

  it("締めの入口に、ページごとの計測の名前と、ログイン中の人向けの行き先を渡す", () => {
    render(<TemplateGuide page={page} />);

    const cta = screen.getByTestId("guide-cta");
    expect(cta.dataset.placement).toBe("guide_match-record");
    expect(cta.dataset.memberHref).toBe("/records/create");
  });

  it("ほかの使い方のページすべてと、一覧へつなぐ", () => {
    render(<TemplateGuide page={page} />);

    const hrefs = within(screen.getByRole("navigation", { name: "ほかの使い方" }))
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));

    expect(hrefs).toEqual([
      "/guide/win-rate",
      "/guide/deck-management",
      "/guide/app",
      "/guide",
    ]);
  });
});

describe("TemplateGuideIndex", () => {
  it("使い方のページすべてへの入口を出す", () => {
    render(<TemplateGuideIndex />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("バトレコの使い方");

    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    for (const guide of GUIDE_PAGES) expect(hrefs).toContain(`/guide/${guide.slug}`);
  });
});
