// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationType } from "@app/types/notification";

import NotificationBell from "./NotificationBell";

/*
 * ヘッダーのベル。サーバ(ヘッダー)が通知一覧を渡したときに、最初の描画から未読の印を出すことと、
 * 同じ一覧を取り直さないことを見る(以前はマウント後に取るまで印が無く、ページを読み直すたびに
 * 数秒消えていた)。渡されなかったときは、従来どおり自分で取る。
 */
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

function notification(id: string, isRead: boolean): NotificationType {
  return {
    id,
    created_at: "2026-12-12T09:00:00+09:00",
    category: "streak",
    title: `通知 ${id}`,
    body: "本文",
    link_url: null,
    is_read: isRead,
  };
}

const twoUnread = [notification("n-1", false), notification("n-2", false), notification("n-3", true)];

// 取りに行った先(パスだけ)
let fetched: string[];

beforeEach(() => {
  vi.useFakeTimers();
  fetched = [];

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      fetched.push(url);

      if (url.startsWith("/api/notifications")) {
        return new Response(JSON.stringify({ notifications: [notification("n-9", false)] }), {
          status: 200,
        });
      }

      return new Response(JSON.stringify({ badges: [] }), { status: 200 });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// 未読の印(件数)。HeroUI の Badge は、消しているときも要素は残して data-invisible を付ける
function badge() {
  const element = screen.getByRole("button", { name: "通知" }).querySelector("span[data-invisible]");
  if (!element) throw new Error("未読の印の要素が無い");

  return { invisible: element.getAttribute("data-invisible") === "true", text: element.textContent };
}

const notificationFetches = () => fetched.filter((url) => url.startsWith("/api/notifications"));

describe("NotificationBell", () => {
  it("サーバが渡した一覧があれば、サーバの HTML から未読の印が出ている", () => {
    const html = renderToString(<NotificationBell userId="uid-1" initialNotifications={twoUnread} />);

    document.body.innerHTML = html;
    const element = document.body.querySelector("span[data-invisible]");
    expect(element?.getAttribute("data-invisible")).toBe("false");
    expect(element?.textContent).toBe("2");
    document.body.innerHTML = "";
  });

  it("サーバが渡した一覧で始め、同じ一覧を取り直さない(環境バッジは従来どおり取る)", async () => {
    render(<NotificationBell userId="uid-1" initialNotifications={twoUnread} />);

    expect(badge()).toEqual({ invisible: false, text: "2" });

    // 最初の取得の待ち(アイドル待ち、または時間待ち)が明けても、通知一覧は取りに行かない
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(notificationFetches()).toEqual([]);
    expect(fetched).toEqual(["/api/users/uid-1/environment_badges"]);
    expect(badge()).toEqual({ invisible: false, text: "2" });
  });

  it("サーバが渡した一覧のあとも、ポーリングで追いかける", async () => {
    render(<NotificationBell userId="uid-1" initialNotifications={twoUnread} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(notificationFetches()).toEqual(["/api/notifications?limit=30"]);
    // 取り直した一覧(未読 1 件)に変わる
    expect(badge()).toEqual({ invisible: false, text: "1" });
  });

  it("未読が無い一覧を渡されたら、印を出さず、取り直しもしない", async () => {
    render(<NotificationBell userId="uid-1" initialNotifications={[notification("n-3", true)]} />);

    expect(badge().invisible).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(notificationFetches()).toEqual([]);
  });

  it("一覧を渡されなかったら(サーバで取れなかった)、従来どおり少し待ってから自分で取る", async () => {
    render(<NotificationBell userId="uid-1" />);

    // 取るまでは印が無い。ページ自身の取得と取り合わないよう、マウント直後には取らない
    expect(badge().invisible).toBe(true);
    expect(fetched).toEqual([]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });

    expect(notificationFetches()).toEqual(["/api/notifications?limit=30"]);
    expect(badge()).toEqual({ invisible: false, text: "1" });
  });
});
