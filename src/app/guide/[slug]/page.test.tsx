import { describe, expect, it, vi } from "vitest";

// notFound() は本物と同じく、呼ばれたら投げる(その先を描かせない)
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);
vi.mock("next/navigation", () => ({ notFound }));

vi.mock("@app/components/templates/Guide", () => ({ default: () => null }));
// メタ情報は OGP 画像の置き場を見にいくので、渡した値をそのまま返すものに置き換える
vi.mock("@app/utils/staticPageMeta", () => ({
  staticPageMetadata: (meta: { path: string; title: string; description: string }) => meta,
}));

const { default: Page, generateMetadata } = await import("@app/guide/[slug]/page");

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });

describe("/guide/[slug]", () => {
  it("ある slug は、そのページを描く", async () => {
    const element = await Page(params("deck-management"));

    expect(element.props.page.slug).toBe("deck-management");
    expect(notFound).not.toHaveBeenCalled();
  });

  it("無い slug は 404 にする", async () => {
    await expect(Page(params("no-such-page"))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("メタ情報は、そのページの URL・題名・説明で作る", async () => {
    expect(await generateMetadata(params("app"))).toMatchObject({
      path: "/guide/app",
      title: "ポケカの対戦記録アプリとして使う｜インストール不要・ホーム画面に追加",
    });
  });

  it("無い slug のメタ情報には、ほかのページの題名や URL を入れない", async () => {
    expect(await generateMetadata(params("no-such-page"))).toEqual({ title: "使い方" });
  });
});
