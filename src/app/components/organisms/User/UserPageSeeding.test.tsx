// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import UserIdentityCard from "@app/components/organisms/User/UserIdentityCard";
import PlayerLinkCard from "@app/components/organisms/User/PlayerLinkCard";
import MyGymCard from "@app/components/organisms/MyGym/MyGymCard";
import { SERVER_SNAPSHOT_FRESH_MS, resetServerSnapshotsForTest } from "@app/utils/serverSnapshot";
import type { ShopType } from "@app/types/shop";
import type { UserType } from "@app/types/user";
import type { UserGymGetResponseType } from "@app/types/user_gym";
import type { UserPlayerType } from "@app/types/user_player";

/*
 * トレーナー情報のページの、名前とユーザID・プレイヤーズクラブ連携・Myジムのカード。
 *
 * サーバ(ページ)が取って渡した値があれば、最初の描画から中身を出す。骨格から始めると、
 * ページを読み直す(Android の引っ張って更新など)たびに、出ていたカードが一瞬骨格に戻って
 * ちらつく(2026-12-12、運営者の録画)。
 * 渡された値が取りたてでなければ(「戻る」でルータキャッシュの描画結果が使い回されたとき)、
 * 中身を出したまま裏で取り直す。
 */

// created_at は API の JSON では文字列だが、型は Date になっている(そのまま渡す)
const user: UserType = {
  id: "uid-1",
  created_at: "2024-09-01T00:00:00+09:00" as unknown as Date,
  name: "ソウタ",
  image_url: "",
};
const userPlayer: UserPlayerType = {
  id: "up-1",
  created_at: "2026-01-01T00:00:00+09:00",
  user_id: "uid-1",
  player_id: "0045780037",
  locked_until: "2020-01-01T00:00:00+09:00",
};
const shop: ShopType = {
  id: 1,
  name: "カードショップ町田",
  zip_code: "",
  prefecture_id: 13,
  prefecture_name: "東京都",
  address: "東京都町田市",
  tel: "",
  business_hours: "",
  url: "",
};
const myGyms: UserGymGetResponseType = {
  limit: 5,
  count: 1,
  user_gyms: [{ shop, created_at: "2026-12-01T00:00:00+09:00" }],
};

// 取得の応答を URL ごとに決める。resolve を遅らせたいときは pending を使う
let responses: Record<string, () => Promise<Response>>;
const fetchMock = vi.fn((url: string) => {
  const key = Object.keys(responses).find((k) => url.startsWith(k));
  return key ? responses[key]() : Promise.reject(new Error(`unexpected fetch ${url}`));
});
const json = (body: unknown, status = 200) => () =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  responses = {};
  resetServerSnapshotsForTest();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const fresh = () => Date.now();
const stale = () => Date.now() - SERVER_SNAPSHOT_FRESH_MS - 60_000;

// 骨格は animate-pulse の帯で描いている
const hasSkeleton = (container: HTMLElement) => container.querySelector(".animate-pulse") !== null;

describe("名前とユーザIDのカード", () => {
  it("サーバが渡した値があれば、最初の描画から名前を出し、取りたてなら取りに行かない", async () => {
    const { container } = render(
      <UserIdentityCard userId="uid-1" initial={user} initialFetchedAt={fresh()} />,
    );

    expect(screen.getByText("ソウタ")).toBeTruthy();
    expect(hasSkeleton(container)).toBe(false);
    await act(async () => {});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("取りたてでなければ、名前を出したまま裏で取り直して差し替える", async () => {
    let resolve!: (r: Response) => void;
    responses["/api/users/uid-1"] = () => new Promise((r) => (resolve = r));

    const { container } = render(
      <UserIdentityCard userId="uid-1" initial={user} initialFetchedAt={stale()} />,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    // 取り直している間も骨格に戻さない
    expect(screen.getByText("ソウタ")).toBeTruthy();
    expect(hasSkeleton(container)).toBe(false);

    await act(async () => resolve(new Response(JSON.stringify({ ...user, name: "そうた" }))));
    expect(await screen.findByText("そうた")).toBeTruthy();
  });

  it("裏の取り直しが失敗しても、出している名前を残す(取得失敗の表示に変えない)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    responses["/api/users/uid-1"] = json({ error: "boom" }, 500);

    render(<UserIdentityCard userId="uid-1" initial={user} initialFetchedAt={stale()} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await act(async () => {});

    expect(screen.getByText("ソウタ")).toBeTruthy();
    expect(screen.queryByText("トレーナー情報の取得に失敗しました")).toBeNull();
  });

  it("サーバで取れなかったときは、これまでどおり骨格から始めて自分で取る", async () => {
    responses["/api/users/uid-1"] = json(user);

    const { container } = render(<UserIdentityCard userId="uid-1" />);

    expect(hasSkeleton(container)).toBe(true);
    expect(await screen.findByText("ソウタ")).toBeTruthy();
  });
});

describe("プレイヤーズクラブ連携のカード", () => {
  it("サーバが渡した連携状態があれば、最初の描画から出し、取りたてなら取りに行かない", async () => {
    const { container } = render(<PlayerLinkCard initial={userPlayer} initialFetchedAt={fresh()} />);

    // 見出しは「プレイヤーズクラブ連携」(2026-12-12、運営者の指示で「との」を外した)
    expect(screen.getByText("プレイヤーズクラブ連携")).toBeTruthy();
    expect(screen.getByText("プレイヤーID:0045780037")).toBeTruthy();
    expect(hasSkeleton(container)).toBe(false);
    await act(async () => {});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("未連携(null)も、最初の描画から「まだ連携されていません」を出す", async () => {
    const { container } = render(<PlayerLinkCard initial={null} initialFetchedAt={fresh()} />);

    expect(screen.getByText("まだ連携されていません")).toBeTruthy();
    expect(hasSkeleton(container)).toBe(false);
  });

  it("取りたてでなければ、出したまま裏で取り直して差し替える", async () => {
    responses["/api/usersplayers"] = json({ ...userPlayer, player_id: "0000000001" });

    const { container } = render(<PlayerLinkCard initial={userPlayer} initialFetchedAt={stale()} />);
    expect(hasSkeleton(container)).toBe(false);

    expect(await screen.findByText("プレイヤーID:0000000001")).toBeTruthy();
  });

  it("裏の取り直しが失敗したら、出している連携状態を残す(「未連携」に化けさせない)", async () => {
    responses["/api/usersplayers"] = json({ error: "boom" }, 500);

    render(<PlayerLinkCard initial={userPlayer} initialFetchedAt={stale()} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await act(async () => {});

    expect(screen.getByText("プレイヤーID:0045780037")).toBeTruthy();
  });

  it("取り直しで機能の停止(503)が分かったら、停止中の案内に変える", async () => {
    responses["/api/usersplayers"] = json({}, 503);

    render(<PlayerLinkCard initial={userPlayer} initialFetchedAt={stale()} />);

    expect(await screen.findByText("現在、この機能は一時的に停止しております。")).toBeTruthy();
  });

  it("サーバで取れなかったときは、これまでどおり骨格から始めて自分で取る", async () => {
    responses["/api/usersplayers"] = json(null);

    const { container } = render(<PlayerLinkCard />);

    expect(hasSkeleton(container)).toBe(true);
    expect(await screen.findByText("まだ連携されていません")).toBeTruthy();
  });
});

/*
 * 連携は一度すると1ヶ月変えられない。形を確かめる前に登録された、形の合わないプレイヤーID
 * (桁の打ち間違い・バトレコのユーザIDの貼り付け)はシティリーグの入賞と結び付かないので、
 * 知らせて、期間の途中でも入れ直せるようにする。
 */
describe("プレイヤーズクラブ連携のカードの、変更できない期間", () => {
  const changeButton = () => screen.getByRole("button", { name: "プレイヤーIDを変更" }) as HTMLButtonElement;
  const future = "2099-01-01T00:00:00+09:00";

  it("形の合うIDは、変更できる日が来るまで変更のボタンを押せない", () => {
    render(<PlayerLinkCard initial={{ ...userPlayer, locked_until: future }} initialFetchedAt={fresh()} />);

    expect(changeButton().disabled).toBe(true);
    expect(screen.getByText(/次に変更できるのは/)).toBeTruthy();
    expect(screen.queryByText(/形が正しくありません/)).toBeNull();
  });

  it("形の合わないIDは、形が正しくないことを知らせ、期間の途中でも変更のボタンを押せる", () => {
    for (const playerId of ["123456789", "12345678901", "AbCdEfGh12345678"]) {
      const { unmount } = render(
        <PlayerLinkCard initial={{ ...userPlayer, player_id: playerId, locked_until: future }} initialFetchedAt={fresh()} />,
      );

      expect(screen.getByText(/形が正しくありません/), playerId).toBeTruthy();
      expect(changeButton().disabled, playerId).toBe(false);
      expect(screen.queryByText(/次に変更できるのは/), playerId).toBeNull();
      unmount();
    }
  });
});

describe("Myジムのカード", () => {
  it("サーバが渡した一覧があれば、最初の描画から店舗を出し、取りたてなら取りに行かない", async () => {
    const { container } = render(<MyGymCard initial={myGyms} initialFetchedAt={fresh()} />);

    expect(screen.getByText("カードショップ町田")).toBeTruthy();
    expect(hasSkeleton(container)).toBe(false);
    await act(async () => {});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("取りたてでなければ、出したまま裏で取り直して差し替える", async () => {
    let resolve!: (r: Response) => void;
    responses["/api/users/my_gyms"] = () => new Promise((r) => (resolve = r));

    const { container } = render(<MyGymCard initial={myGyms} initialFetchedAt={stale()} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByText("カードショップ町田")).toBeTruthy();
    expect(hasSkeleton(container)).toBe(false);

    const renamed = { ...myGyms, user_gyms: [{ ...myGyms.user_gyms[0], shop: { ...shop, name: "ホビーステーション町田" } }] };
    await act(async () => resolve(new Response(JSON.stringify(renamed))));
    expect(await screen.findByText("ホビーステーション町田")).toBeTruthy();
  });

  it("サーバで取れなかったときは、これまでどおり骨格から始めて自分で取る", async () => {
    responses["/api/users/my_gyms"] = json(myGyms);

    const { container } = render(<MyGymCard />);

    expect(hasSkeleton(container)).toBe(true);
    expect(await screen.findByText("カードショップ町田")).toBeTruthy();
  });
});
