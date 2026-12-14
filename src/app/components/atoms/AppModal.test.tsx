// @vitest-environment jsdom
import { ModalBody, ModalContent } from "@heroui/react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Modal } from "@app/components/atoms/AppModal";

/*
 * 閉じるボタン(×)の大きさをモーダル間で揃える。
 * 以前はモーダルごとに既定(32px)・text-xl(36px)・text-2xl(40px)とばらばらだったので、
 * AppModal が一律に text-xl を付け、呼び出し側は大きさを指定しない。
 */
describe("Modal の閉じるボタン", () => {
  function renderModal(props: Partial<React.ComponentProps<typeof Modal>> = {}) {
    render(
      <Modal isOpen {...props}>
        <ModalContent>
          <ModalBody>本文</ModalBody>
        </ModalContent>
      </Modal>,
    );
    return screen.getByRole("button", { name: "Close" });
  }

  it("中央のダイアログには既定の大きさが付く", () => {
    expect(renderModal({ placement: "center" }).className).toContain("text-xl");
  });

  it("下寄せシートでも同じ大きさになる", () => {
    expect(renderModal({ placement: "bottom" }).className).toContain("text-xl");
  });

  it("位置や色を上書きしても大きさは残る", () => {
    const button = renderModal({
      placement: "center",
      classNames: { closeButton: "-top-12 text-white" },
    });

    expect(button.className).toContain("text-xl");
    expect(button.className).toContain("text-white");
  });
});

/*
 * 中央ダイアログの wrapper の高さ。HeroUI 既定は visualViewport.height の実測値(h-(--visual-viewport-height))で、
 * モバイルのツールバーの出し入れに追従して中央位置が動き、ログインのポップアップから戻った瞬間にちらつく。
 * キーボードには追従しつつツールバーには追従しない min(100svh, …) に置き換える。
 * 下寄せのシートは下端に貼り付くため、実測値のまま。
 */
describe("Modal の wrapper の高さ", () => {
  // モーダルは body 直下のポータルに出るので、前のテストのものが残らないよう毎回片付ける
  afterEach(cleanup);

  function renderWrapper(props: Partial<React.ComponentProps<typeof Modal>> = {}) {
    render(
      <Modal isOpen {...props}>
        <ModalContent>
          <ModalBody>本文</ModalBody>
        </ModalContent>
      </Modal>,
    );
    const wrappers = document.querySelectorAll('[data-slot="wrapper"]');
    const wrapper = wrappers[wrappers.length - 1];
    if (!wrapper) throw new Error("wrapper が見つからない");
    return wrapper.className;
  }

  const CENTER_HEIGHT =
    "supports-[height:100svh]:h-[min(100svh,var(--visual-viewport-height,100dvh))]";
  const HEROUI_HEIGHT = "h-(--visual-viewport-height)";

  it("中央のダイアログはキーボードにだけ追従する高さ(ツールバーの出し入れで動かない)", () => {
    const className = renderWrapper({ placement: "center" });
    expect(className).toContain(CENTER_HEIGHT);
    // svh 非対応のブラウザ向けに HeroUI の既定(実測値)も残す(対応ブラウザでは後勝ちでこちらが効く)
    expect(className).toContain(HEROUI_HEIGHT);
  });

  it("下寄せシートは visualViewport の実測値のまま(下端に貼り付く)", () => {
    const className = renderWrapper({ placement: "bottom" });
    expect(className).toContain(HEROUI_HEIGHT);
    expect(className).not.toContain(CENTER_HEIGHT);
  });

  it("未指定(auto: モバイルでは下端)も実測値のまま", () => {
    expect(renderWrapper()).toContain(HEROUI_HEIGHT);
  });

  it("呼び出し側の wrapper のクラスは残る", () => {
    const className = renderWrapper({
      placement: "center",
      classNames: { wrapper: "items-start" },
    });
    expect(className).toContain(CENTER_HEIGHT);
    expect(className).toContain("items-start");
  });
});

/*
 * モーダル本体を中身に押し広げさせない(min-w-0)。
 * HeroUI の本体は flex の子で、既定では中身の最小幅より狭くならない。長い名前や横スクロールの列があると、
 * 左右の余白が消えて画面いっぱいに広がっていた(2026-12-13)。jsdom は配置を計算しないので、指定の有無だけ見る。
 */
describe("Modal の本体の幅", () => {
  afterEach(cleanup);

  function renderBase(props: Partial<React.ComponentProps<typeof Modal>> = {}) {
    render(
      <Modal isOpen {...props}>
        <ModalContent>
          <ModalBody>本文</ModalBody>
        </ModalContent>
      </Modal>,
    );
    const bases = document.querySelectorAll('section[data-slot="base"], [role="dialog"][data-slot="base"]');
    const base = bases[bases.length - 1] ?? screen.getAllByRole("dialog").pop();
    if (!base) throw new Error("本体が見つからない");
    return base.className.split(/\s+/);
  }

  it("中央のダイアログも下寄せシートも、未指定(auto)も min-w-0 が付く", () => {
    expect(renderBase({ placement: "center" })).toContain("min-w-0");
    cleanup();
    expect(renderBase({ placement: "bottom" })).toContain("min-w-0");
    cleanup();
    expect(renderBase({})).toContain("min-w-0");
  });

  it("呼び出し側の base のクラスは残り、下寄せシートの上下の余白の打ち消しも残る", () => {
    const sheet = renderBase({ placement: "bottom", classNames: { base: "max-h-[90%]" } });
    expect(sheet).toContain("min-w-0");
    expect(sheet).toContain("sm:my-0");
    expect(sheet).toContain("max-h-[90%]");
  });

  it("呼び出し側が min-w-* を指定すれば、そちらが効く", () => {
    const base = renderBase({ placement: "center", classNames: { base: "min-w-80" } });
    expect(base).toContain("min-w-80");
    expect(base).not.toContain("min-w-0");
  });
});

/*
 * 本文は縦にだけ送る。iOS では、縦にスクロールする本文の上で指を横に動かすと本文ごと左右に跳ねるため、
 * すべてのモーダルの本文に横の跳ね返りを切る指定と touch-action を入れる(最初は webapp #155 で1つだけに入れた)。
 */
describe("Modal の本文の指の動き", () => {
  afterEach(cleanup);

  function renderBody(props: Partial<React.ComponentProps<typeof Modal>> = {}) {
    render(
      <Modal isOpen {...props}>
        <ModalContent>
          <ModalBody data-testid="body">本文</ModalBody>
        </ModalContent>
      </Modal>,
    );
    return screen.getByTestId("body").className.split(/\s+/);
  }

  it("本文に、横の跳ね返りを切る指定と、縦だけ送る指定(2本指の拡大は残す)が付く", () => {
    for (const placement of ["center", "bottom", undefined] as const) {
      const classes = renderBody({ placement });
      expect(classes).toContain("overscroll-x-none");
      expect(classes).toContain("touch-pan-y");
      expect(classes).toContain("touch-pinch-zoom");
      cleanup();
    }
  });

  it("本文の中の縦にだけスクロールする箱(HeroUI の CardBody など)にも同じ指定を掛け、横にも送る箱は除く", () => {
    const classes = renderBody({ scrollBehavior: "inside" });
    const inner = "[&_.overflow-y-auto:not(.overflow-x-auto,.overflow-x-scroll)]";
    expect(classes).toContain(`${inner}:touch-pan-y`);
    expect(classes).toContain(`${inner}:touch-pinch-zoom`);
  });

  it("呼び出し側の本文のクラスは残る", () => {
    const classes = renderBody({ classNames: { body: "px-2 overflow-y-auto" } });
    expect(classes).toContain("px-2");
    expect(classes).toContain("overflow-y-auto");
    expect(classes).toContain("touch-pan-y");
  });

  it("呼び出し側が touch-* や overscroll-x-* を指定すれば、そちらが効く", () => {
    const classes = renderBody({ classNames: { body: "touch-auto overscroll-x-contain" } });
    expect(classes).toContain("touch-auto");
    expect(classes).not.toContain("touch-pan-y");
    expect(classes).not.toContain("touch-pinch-zoom");
    expect(classes).toContain("overscroll-x-contain");
    expect(classes).not.toContain("overscroll-x-none");
  });
});
