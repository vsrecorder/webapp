import { describe, expect, it, vi } from "vitest";

// 画像の置き場(S3)へは行かせない。URL が決まったときと、決まらないときの両方を見る
const ogImageUrlFor = vi.hoisted(() => vi.fn<() => string | null>());
vi.mock("@app/utils/ogStorage", () => ({ ogImageUrlFor }));
vi.mock("@app/utils/ogImage", () => ({
  OG_SIZE: { width: 1200, height: 630 },
  renderSiteOgImage: vi.fn(),
}));

import { staticPageMetadata } from "@app/utils/staticPageMeta";

const page = {
  path: "/terms",
  title: "利用規約",
  description: "バトレコの利用規約です。",
};

describe("文章だけの公開ページのメタ情報", () => {
  it("共有したときの URL・題名・説明が、トップではなくそのページのものになる", () => {
    ogImageUrlFor.mockReturnValue("https://cdn.example/og/site.png");
    const metadata = staticPageMetadata(page);

    expect(metadata.title).toBe("利用規約");
    expect(metadata.alternates?.canonical).toBe("/terms");
    expect(metadata.openGraph).toMatchObject({
      url: "/terms",
      title: "利用規約 | バトレコ",
      description: "バトレコの利用規約です。",
      siteName: "バトレコ",
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "利用規約 | バトレコ",
      description: "バトレコの利用規約です。",
    });
  });

  it("画像はサイト共通の1枚を使う", () => {
    ogImageUrlFor.mockReturnValue("https://cdn.example/og/site.png");
    const metadata = staticPageMetadata(page);

    expect(metadata.openGraph?.images).toEqual([
      { url: "https://cdn.example/og/site.png", width: 1200, height: 630, alt: "利用規約 | バトレコ" },
    ]);
    expect(metadata.twitter?.images).toEqual(["https://cdn.example/og/site.png"]);
  });

  it("画像の URL が決まらない環境では、画像を出さない(ほかは出す)", () => {
    ogImageUrlFor.mockReturnValue(null);
    const metadata = staticPageMetadata(page);

    expect(metadata.openGraph?.images).toBeUndefined();
    expect(metadata.twitter?.images).toBeUndefined();
    expect(metadata.openGraph).toMatchObject({ url: "/terms" });
  });
});
