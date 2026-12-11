// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { LuHouse } from "react-icons/lu";
import { afterEach, describe, expect, it, vi } from "vitest";

import PanelHeading from "@app/components/atoms/PanelHeading";
import PushNotificationCard from "@app/components/organisms/User/PushNotificationCard";

/*
 * 通知のパネルの見出しは、トレーナー情報のページのほかのパネル(Myジムなど)と同じ見た目で出す。
 * 以前はこのパネルだけ文字とアイコンが大きく、受け取っているときはアイコンが青かった。
 */

const push = vi.hoisted(() => ({
  state: {
    ready: true,
    support: "supported",
    permission: "granted",
    subscribed: false,
    busy: false,
    subscribe: async () => ({ ok: true }),
    unsubscribe: async () => true,
  },
}));

vi.mock("@app/hooks/usePushSubscription", () => ({ usePushSubscription: () => push.state }));
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: () => {} }));

afterEach(cleanup);

// 見出しの文字とアイコンのクラスを取り出す
function headingClasses(label: string) {
  const text = screen.getByText(label);
  const icon = text.parentElement?.querySelector("svg");

  return {
    row: text.parentElement?.getAttribute("class"),
    text: text.getAttribute("class"),
    icon: icon?.getAttribute("class"),
  };
}

describe("PushNotificationCard の準備ができるまで", () => {
  // 何も出さないと、カードが後から現れて、下に並ぶパネルを押し下げる(390px 幅で 180px ほど)
  it("端末の状態が分かるまでは、実カードと同じ構成の骨格で場所を取っておく", () => {
    push.state.ready = false;

    try {
      render(<PushNotificationCard />);

      const skeleton = screen.getByTestId("push-notification-card-skeleton");
      // 高さは実物と同じ説明文で取る(行数は画面の幅で変わる)。読み上げには出さない
      const sizer = skeleton.querySelector("p");
      expect(sizer?.getAttribute("aria-hidden")).toBe("true");
      expect(sizer?.getAttribute("class")).toContain("invisible");
      expect(sizer?.textContent).toContain("端末の通知でお知らせします。");
      // 押せるものは、状態が分かるまで出さない
      expect(screen.queryByRole("button")).toBeNull();
      expect(screen.queryByText("通知")).toBeNull();
    } finally {
      push.state.ready = true;
    }
  });

  it("状態が分かったら、骨格ではなく実カードを出す(説明文は骨格と同じ文)", () => {
    push.state.subscribed = false;
    render(<PushNotificationCard />);

    expect(screen.queryByTestId("push-notification-card-skeleton")).toBeNull();
    expect(screen.getByText("通知")).toBeTruthy();
    expect(
      screen.getByText(/端末の通知でお知らせします。この端末ではまだ受け取っていません。/),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "この端末で受け取る" })).toBeTruthy();
  });
});

describe("PushNotificationCard の見出し", () => {
  it.each([
    ["受け取っているとき", true],
    ["受け取っていないとき", false],
  ])("%sも、ほかのパネルの見出しと同じ文字とアイコンで出す", (_name, subscribed) => {
    push.state.subscribed = subscribed;

    render(
      <>
        <PanelHeading icon={LuHouse}>Myジム</PanelHeading>
        <PushNotificationCard />
      </>,
    );

    const reference = headingClasses("Myジム");
    expect(reference.icon).toBeTruthy();
    expect(headingClasses("通知")).toEqual(reference);
  });

  it("受け取っているかどうかで、アイコンの形だけが変わる", () => {
    const iconMarkup = (subscribed: boolean) => {
      push.state.subscribed = subscribed;
      render(<PushNotificationCard />);
      const markup = screen.getByText("通知").parentElement?.querySelector("svg")?.innerHTML;
      cleanup();

      return markup;
    };

    expect(iconMarkup(true)).toBeTruthy();
    expect(iconMarkup(true)).not.toEqual(iconMarkup(false));
  });
});
