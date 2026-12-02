// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// HeroUI の Image は内部で作った画像要素で読み込みの成否を見て onError を呼ぶが、
// jsdom は画像を読まないので決着しない。素の img に差し替え、error イベントで onError を呼ぶ
vi.mock("@heroui/react", () => ({
  Image: ({
    onError,
    onLoad,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & {
    onError?: () => void;
    onLoad?: () => void;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={props.alt} onError={() => onError?.()} onLoad={() => onLoad?.()} />
  ),
}));

import EnvironmentBadgeImage from "@app/components/atoms/EnvironmentBadgeImage";

describe("EnvironmentBadgeImage", () => {
  afterEach(cleanup);

  it("読み込めている間は環境の画像を出す", () => {
    render(
      <EnvironmentBadgeImage
        alt="ハドウシーカー"
        environmentId="m7"
        fallback={<span>代わり</span>}
      />,
    );

    const image = screen.getByAltText("ハドウシーカー") as HTMLImageElement;
    expect(image.src).toContain("achievement_m7.png");
    expect(screen.queryByText("代わり")).toBeNull();
  });

  it("読み込みに失敗したら代わりの表示に切り替え、呼び出し側の onError も呼ぶ", () => {
    const onError = vi.fn();
    render(
      <EnvironmentBadgeImage
        alt="シャイニートレジャーex"
        environmentId="sv4a"
        onError={onError}
        fallback={<span>代わり</span>}
      />,
    );

    fireEvent.error(screen.getByAltText("シャイニートレジャーex"));

    expect(screen.queryByAltText("シャイニートレジャーex")).toBeNull();
    expect(screen.getByText("代わり")).toBeTruthy();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("失敗の後に別の環境へ変わったら、その環境の画像を読みに行く", () => {
    const { rerender } = render(
      <EnvironmentBadgeImage alt="環境" environmentId="sv4a" fallback={<span>代わり</span>} />,
    );
    fireEvent.error(screen.getByAltText("環境"));
    expect(screen.getByText("代わり")).toBeTruthy();

    rerender(
      <EnvironmentBadgeImage alt="環境" environmentId="m7" fallback={<span>代わり</span>} />,
    );

    const image = screen.getByAltText("環境") as HTMLImageElement;
    expect(image.src).toContain("achievement_m7.png");
    expect(screen.queryByText("代わり")).toBeNull();
  });
});
