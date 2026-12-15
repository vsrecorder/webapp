// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import UserAvatar from "@app/components/atoms/UserAvatar";

/*
 * 利用者のアイコンは、最初の描画から画像が見える形で出す。HeroUI の Avatar のままだと、
 * 読み込みを JavaScript で確かめるまで画像が透明で、ページを読み直すたびにアイコンが一瞬
 * 灰色の丸に戻ってちらつく(2026-12-12、運営者の録画)。
 * 読み込みに失敗したときだけ、これまでどおり透明に戻す(壊れた画像の印を出さない)。
 */

// HeroUI の Avatar は、マウント後に new Image() で画像を読み直して成否を知る。
// その Image を差し替えて、読み込みの結果をテストから決める
type FakeImage = { onload: null | ((e: unknown) => void); onerror: null | ((e: unknown) => void); complete: boolean; naturalWidth: number; naturalHeight: number; src: string };
const images: FakeImage[] = [];
class FakeImageClass {
  onload: FakeImage["onload"] = null;
  onerror: FakeImage["onerror"] = null;
  complete = false;
  naturalWidth = 0;
  naturalHeight = 0;
  src = "";
  constructor() {
    images.push(this);
  }
}

beforeEach(() => {
  images.length = 0;
  vi.stubGlobal("Image", FakeImageClass);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// 最後に作られた Image の読み込みを、失敗させる
const failLatest = () => act(() => images.at(-1)?.onerror?.(new Event("error")));

const img = (container: HTMLElement) => container.querySelector("img") as HTMLImageElement;

describe("UserAvatar", () => {
  it("読み込みを確かめる前から、画像を見える形(!opacity-100)で出す", () => {
    const { container } = render(<UserAvatar src="https://example.com/a.png" />);

    // HeroUI の既定(opacity-0)の後ろに足されるので、important で勝たせている
    expect(img(container).className.split(/\s+/)).toContain("!opacity-100");
  });

  it("読み込みに失敗したら、これまでどおり透明に戻す(壊れた画像の印を出さない)", () => {
    const { container } = render(<UserAvatar src="https://example.com/a.png" />);

    failLatest();

    const cls = img(container).className.split(/\s+/);
    expect(cls).toContain("opacity-0");
    expect(cls).not.toContain("!opacity-100");
  });

  it("画像が変わったら、もう一度見える形で出す", () => {
    const { container, rerender } = render(<UserAvatar src="https://example.com/a.png" />);
    failLatest();
    expect(img(container).className.split(/\s+/)).not.toContain("!opacity-100");

    rerender(<UserAvatar src="https://example.com/b.png" />);

    expect(img(container).className.split(/\s+/)).toContain("!opacity-100");
  });

  it("呼び出し側が渡したクラスと onError も生かす", () => {
    const onError = vi.fn();
    const { container } = render(
      <UserAvatar
        src="https://example.com/a.png"
        classNames={{ base: "ring-2" }}
        imgProps={{ className: "rounded-none" }}
        onError={onError}
      />,
    );

    expect(img(container).className).toContain("rounded-none");
    expect(container.querySelector("span")?.className).toContain("ring-2");
    failLatest();
    expect(img(container).className).toContain("rounded-none");
    expect(onError).toHaveBeenCalledTimes(1);
  });

  // Avatar は onError が変わるたびに画像の読み直しをやり直す。描画のたびに作り直すと読み直しが続く
  it("描画し直しても、画像の読み直しを繰り返さない", () => {
    const { rerender } = render(<UserAvatar src="https://example.com/a.png" />);
    const count = images.length;

    rerender(<UserAvatar src="https://example.com/a.png" onError={() => {}} />);
    rerender(<UserAvatar src="https://example.com/a.png" onError={() => {}} />);

    expect(images.length).toBe(count);
  });
});
