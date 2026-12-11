// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import TemplateUser from "@app/components/templates/User";

/*
 * トレーナー情報のページのパネルの並び(2026-12-12、運営者の指示)。
 * 名前とユーザIDのカードの下に、通知 → プレイヤーズクラブとの連携 → AI エージェント連携 → Myジム を並べる。
 * 称号とランク・バッジは出さない(ダッシュボードにある)。
 */

// 並びと渡す値だけを見るので、各パネルは名前を出すだけのものに差し替える(取得やフックを持ち込まない)
const { props, panel } = vi.hoisted(() => {
  const props: Record<string, unknown> = {};
  const panel = (name: string) => {
    function Panel(p: unknown) {
      props[name] = p;
      return <div data-testid="panel">{name}</div>;
    }
    return Panel;
  };
  return { props, panel };
});
vi.mock("@app/components/organisms/User/UserIdentityCard", () => ({ default: panel("identity") }));
vi.mock("@app/components/organisms/User/PlayerLinkCard", () => ({ default: panel("player-link") }));
vi.mock("@app/components/organisms/MyGym/MyGymCard", () => ({ default: panel("my-gym") }));
vi.mock("@app/components/organisms/User/ApiTokenCard", () => ({ default: panel("api-token") }));
vi.mock("@app/components/organisms/User/PushNotificationCard", () => ({ default: panel("push") }));

afterEach(cleanup);

describe("TemplateUser", () => {
  it("名前とユーザIDのカードの下に、通知・プレイヤーズクラブとの連携・AI エージェント連携・Myジムだけをこの順に並べる", () => {
    render(
      <TemplateUser
        id="user-1"
        apiTokens={null}
        apiTokensFetchedAt={null}
        mcpUrl="https://example.com/mcp"
      />,
    );

    expect(screen.getAllByTestId("panel").map((panel) => panel.textContent)).toEqual([
      "identity",
      "push",
      "player-link",
      "api-token",
      "my-gym",
    ]);
  });

  // ページを読み直すたびにカードが一瞬骨格に戻ってちらつかないよう、サーバで取った値を渡す
  it("サーバで取った値と取った時刻・通知の前回の形を、それぞれのカードへ渡す", () => {
    const user = { id: "user-1", created_at: new Date(0), name: "ソウタ", image_url: "" };
    const myGyms = { limit: 5, count: 0, user_gyms: [] };

    render(
      <TemplateUser
        id="user-1"
        apiTokens={null}
        apiTokensFetchedAt={null}
        mcpUrl="https://example.com/mcp"
        initialData={{ user, userPlayer: null, myGyms, fetchedAt: 1234 }}
        pushCardState="subscribed"
      />,
    );

    expect(props["identity"]).toMatchObject({ userId: "user-1", initial: user, initialFetchedAt: 1234 });
    expect(props["player-link"]).toMatchObject({ initial: null, initialFetchedAt: 1234 });
    expect(props["my-gym"]).toMatchObject({ initial: myGyms, initialFetchedAt: 1234 });
    expect(props["push"]).toMatchObject({ initialState: "subscribed" });
  });
});
