// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import DeckOptionImage from "./DeckOptionImage";

describe("DeckOptionImage", () => {
  afterEach(cleanup);

  it("読み込み中は下地を出し、画像は伏せておく", () => {
    render(<DeckOptionImage code="abcdef-123456-abcdef" />);

    const img = screen.getByAltText("abcdef-123456-abcdef");
    expect(img.getAttribute("src")).toContain("abcdef-123456-abcdef");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.className).toContain("opacity-0");
    expect(screen.getByTestId("deck-option-image-placeholder")).toBeTruthy();
  });

  it("読み終わったら下地を外して画像を見せる", () => {
    render(<DeckOptionImage code="abcdef-123456-abcdef" />);

    const img = screen.getByAltText("abcdef-123456-abcdef");
    fireEvent.load(img);

    expect(img.className).not.toContain("opacity-0");
    expect(screen.queryByTestId("deck-option-image-placeholder")).toBeNull();
  });

  it("デッキコードの無いデッキは、画像を読みに行かず空の枠だけを描く", () => {
    const { container } = render(<DeckOptionImage code={undefined} />);

    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByTestId("deck-option-image-placeholder")).toBeNull();
    expect(container.firstElementChild?.className).toContain("aspect-2/1");
  });
});
