// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import UserMenu from "@app/components/organisms/Layout/UserMenu";

import { UserAvatarProvider, useUserAvatar } from "@app/contexts/UserAvatarContext";
import { UserType } from "@app/types/user";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

// jsdom は ResizeObserver を持たない(HeroUI のポップオーバーが位置決めに使う)
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

/*
 * ヘッダーのユーザメニューは共通レイアウトにあり、画面を移っても描き直されない。
 * サーバが渡した名前・最初に取ったランクを出し続けると、プロフィールを変えたあと・記録を付けて
 * ランクが動いたあとも、読み込み直すまで前の内容が残る。
 */

const user = { id: "u1", name: "前の名前", image_url: "" } as unknown as UserType;

// トレーナー情報のページで名前を変えたことの代わり
function Rename({ to }: { to: string }) {
  const { setName } = useUserAvatar();

  return <button onClick={() => setName(to)}>名前を変える</button>;
}

function renderMenu() {
  return render(
    <UserAvatarProvider>
      <Rename to="新しい名前" />
      <UserMenu user={user} iconUrl="" isDevEnv={false} />
    </UserAvatarProvider>,
  );
}

// ランクの取得だけ答える上流。答えは呼ぶたびに answers の先頭から使う
function stubDesignation(answers: Array<() => Response | Promise<Response>>) {
  const fetchMock = vi.fn(async () => {
    const next = answers.shift();
    if (!next) throw new Error("想定より多く取りに行った");

    return next();
  });
  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

const tier = (value: number) => () =>
  new Response(JSON.stringify({ current: { tier: value } }), {
    headers: { "content-type": "application/json" },
  });

const trigger = () => document.querySelector("[aria-haspopup]") as HTMLElement;
const openMenu = async () => {
  fireEvent.click(trigger());
  await screen.findByRole("menu");
};
const closeMenu = async () => {
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("UserMenu の名前", () => {
  it("この画面で名前を変えていなければ、サーバが渡した名前を出す", async () => {
    stubDesignation([tier(1)]);
    renderMenu();

    await openMenu();

    expect(screen.getByText("前の名前")).toBeTruthy();
  });

  it("この画面で名前を変えたら、読み込み直さなくても新しい名前を出す", async () => {
    stubDesignation([tier(1)]);
    renderMenu();

    fireEvent.click(screen.getByRole("button", { name: "名前を変える" }));
    await openMenu();

    expect(screen.getByText("新しい名前")).toBeTruthy();
    expect(screen.queryByText("前の名前")).toBeNull();
  });
});

describe("UserMenu のランク", () => {
  it("開くたびに取り直し、動いたランクを出す", async () => {
    const fetchMock = stubDesignation([tier(1), tier(3)]);
    renderMenu();

    await openMenu();
    await screen.findByText("モンスターボール級");
    await closeMenu();

    // このあいだに記録を付けてランクが上がった
    await openMenu();
    await screen.findByText("スーパーボール級");

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("取り直しに失敗しても、前に取れたランクを出したままにする", async () => {
    stubDesignation([tier(1), () => Promise.reject(new Error("offline"))]);
    renderMenu();

    await openMenu();
    await screen.findByText("モンスターボール級");
    await closeMenu();

    await openMenu();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(screen.getByText("モンスターボール級")).toBeTruthy();
    expect(screen.queryByText("ランクなし")).toBeNull();
  });

  it("一度も取れていなければ「ランクなし」を出し、次に開いたときに取り直す", async () => {
    const fetchMock = stubDesignation([() => Promise.reject(new Error("offline")), tier(1)]);
    renderMenu();

    await openMenu();
    await screen.findByText("ランクなし");
    await closeMenu();

    await openMenu();
    await screen.findByText("モンスターボール級");

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
