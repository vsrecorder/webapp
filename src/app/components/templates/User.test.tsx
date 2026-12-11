// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import TemplateUser from "@app/components/templates/User";

/*
 * トレーナー情報のページのパネルの並び(2026-12-12、運営者の指示)。
 * 名前とユーザIDのカードの下に、通知 → プレイヤーズクラブとの連携 → AI エージェント連携 → Myジム を並べる。
 * 称号とランク・バッジは出さない(ダッシュボードにある)。
 */

// 並びだけを見るので、各パネルは名前を出すだけのものに差し替える(取得やフックを持ち込まない)
vi.mock("@app/components/organisms/User/UserIdentityCard", () => ({ default: () => <div data-testid="panel">identity</div> }));
vi.mock("@app/components/organisms/User/PlayerLinkCard", () => ({ default: () => <div data-testid="panel">player-link</div> }));
vi.mock("@app/components/organisms/MyGym/MyGymCard", () => ({ default: () => <div data-testid="panel">my-gym</div> }));
vi.mock("@app/components/organisms/User/ApiTokenCard", () => ({ default: () => <div data-testid="panel">api-token</div> }));
vi.mock("@app/components/organisms/User/PushNotificationCard", () => ({ default: () => <div data-testid="panel">push</div> }));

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
});
