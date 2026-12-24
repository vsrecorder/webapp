// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { mutate } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ShopType } from "@app/types/shop";
import type {
  UserGymGetResponseType,
  UserGymOfficialEventGetResponseType,
  UserGymType,
} from "@app/types/user_gym";

const { refreshPrefetchedPages, routerRefresh } = vi.hoisted(() => ({
  refreshPrefetchedPages: vi.fn(),
  routerRefresh: vi.fn(),
}));
vi.mock("@app/utils/routerCacheClient", () => ({ refreshPrefetchedPages }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: routerRefresh }) }));
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));
vi.mock("@app/utils/dailyActivity", async (original) => ({
  ...(await original<typeof import("@app/utils/dailyActivity")>()),
  sendDailyActivity: vi.fn(() => Promise.resolve()),
}));
// 登録・解除に成功したことだけを伝える代わりの部品(検索と送信は MyGymEditModal の仕事)
vi.mock("@app/components/organisms/MyGym/MyGymEditModal", () => ({
  default: ({ onChanged }: { onChanged: () => void }) => (
    <button onClick={onChanged}>登録・解除に成功</button>
  ),
}));

const { default: MyGymPanel } = await import("@app/components/organisms/MyGym/MyGymPanel");
const { default: MyGymCard } = await import("@app/components/organisms/MyGym/MyGymCard");
const { default: NextGymPromptCard } =
  await import("@app/components/organisms/NextGym/NextGymPromptCard");
const { myGymEventsSwrKey, refreshMyGymsOnHome } = await import("@app/utils/myGymClient");

/*
 * ホームの外でMyジムを登録・解除したあと、ホームのパネルに古い一覧が残らないこと。
 *
 * 本番と同じく SWR の既定のキャッシュを使う(画面をまたいで1つのキャッシュを共有する形)。
 */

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
const gym: UserGymType = { shop, created_at: "2026-12-01T00:00:00+09:00" };
const range = { startDate: "2026-12-24", endDate: "2026-12-30" };
const NOT_REGISTERED = "よく行く店舗を登録しませんか？";

const eventsOf = (gyms: UserGymType[]) =>
  ({
    limit: 5,
    count: 0,
    user_gyms: gyms,
    official_events: [],
  }) as unknown as UserGymOfficialEventGetResponseType;
const gymsOf = (gyms: UserGymType[]): UserGymGetResponseType => ({
  limit: 5,
  count: gyms.length,
  user_gyms: gyms,
});

// 上流に登録されているMyジム
let registered: UserGymType[];

beforeEach(() => {
  registered = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        registered = [gym];
        return new Response("{}", { status: 201 });
      }
      return new Response(
        JSON.stringify(
          url.includes("official_events") ? eventsOf(registered) : gymsOf(registered),
        ),
      );
    }),
  );
});

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  await mutate(() => true, undefined, { revalidate: false });
});

// ホームを開き、アプリに戻ってきたときの取り直しでキャッシュを残してから、別の画面へ移る
async function visitHomeAndLeave() {
  const home = render(<MyGymPanel initialEvents={eventsOf(registered)} initialRange={range} />);
  await act(async () => {
    await mutate(
      myGymEventsSwrKey(range.startDate, range.endDate),
      eventsOf(registered),
      { revalidate: false },
    );
  });
  home.unmount();
}

const openHome = () =>
  render(<MyGymPanel initialEvents={eventsOf(registered)} initialRange={range} />);

describe("refreshMyGymsOnHome", () => {
  it("前の訪問で残った取得結果より、サーバ描画で渡された新しい一覧を出す", async () => {
    await visitHomeAndLeave();
    registered = [gym];
    refreshMyGymsOnHome();

    openHome();
    expect(screen.queryByText(NOT_REGISTERED)).toBeNull();
    // 空にするだけで、取り直しの往復は増やさない
    expect(fetch).not.toHaveBeenCalled();
    expect(refreshPrefetchedPages).toHaveBeenCalledTimes(1);
  });

  it("関係のない取得結果は捨てない", async () => {
    await mutate("/api/other", "残す", { revalidate: false });
    refreshMyGymsOnHome();

    let kept: unknown;
    await mutate("/api/other", (current: unknown) => (kept = current), { revalidate: false });
    expect(kept).toBe("残す");
  });
});

describe("ホームの外での登録・解除", () => {
  it("トレーナー情報のページで登録すると、次に開いたホームのパネルに出る", async () => {
    await visitHomeAndLeave();

    const page = render(<MyGymCard initial={gymsOf([])} initialFetchedAt={Date.now()} />);
    registered = [gym];
    fireEvent.click(screen.getByText("登録・解除に成功"));

    // このカードの一覧も取り直す
    await waitFor(() => expect(screen.getByText(shop.name)).toBeTruthy());
    expect(refreshPrefetchedPages).toHaveBeenCalledTimes(1);
    page.unmount();

    openHome();
    expect(screen.queryByText(NOT_REGISTERED)).toBeNull();
  });

  it("トレーナー情報のページで解除すると、次に開いたホームのパネルから消える", async () => {
    registered = [gym];
    await visitHomeAndLeave();

    const page = render(<MyGymCard initial={gymsOf([gym])} initialFetchedAt={Date.now()} />);
    registered = [];
    fireEvent.click(screen.getByText("登録・解除に成功"));
    await waitFor(() => expect(screen.getByText("まだ登録されていません")).toBeTruthy());
    page.unmount();

    openHome();
    expect(screen.getByText(NOT_REGISTERED)).toBeTruthy();
  });

  it("記録の詳細の「次はどこで対戦する？」で登録すると、次に開いたホームのパネルに出る", async () => {
    await visitHomeAndLeave();

    const page = render(
      <NextGymPromptCard placement="record" recordId="r1" shop={shop} nextEvent={null} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Myジムに登録する" }));
    await waitFor(() => expect(screen.getByText("ホームで予定を見る")).toBeTruthy());
    expect(refreshPrefetchedPages).toHaveBeenCalledTimes(1);
    page.unmount();

    openHome();
    expect(screen.queryByText(NOT_REGISTERED)).toBeNull();
  });

  it("ホームの「次はどこで対戦する？」では「登録しました」を見せてから捨てる", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<NextGymPromptCard placement="home" recordId="r1" shop={shop} nextEvent={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Myジムに登録する" }));
    await waitFor(() => expect(screen.getByText("Myジムに登録しました")).toBeTruthy());
    expect(refreshPrefetchedPages).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(1500));
    expect(refreshPrefetchedPages).toHaveBeenCalledTimes(1);
    expect(routerRefresh).toHaveBeenCalledTimes(1);
  });
});

/*
 * ホームの上部にある「次はどこで対戦する？」「次の対戦」のカードはサーバ描画で、Myジムの有無と
 * 案内を閉じたかどうかで出し分けている。パネルやカードの操作のあとに描き直さないと、前のカードが残る。
 */
describe("ホームの案内カードとの食い違いを残さない", () => {
  it("ホームのMyジムのパネルで登録・解除したら、ホームを描き直させる", async () => {
    openHome();
    registered = [gym];
    fireEvent.click(screen.getByText("登録・解除に成功"));

    expect(refreshPrefetchedPages).toHaveBeenCalledTimes(1);
    // パネル自身の一覧も取り直す
    await waitFor(() => expect(fetch).toHaveBeenCalled());
  });

  it("記録の詳細で案内を閉じたら、先読みしたホームに残っている同じ案内を捨てる", () => {
    render(<NextGymPromptCard placement="record" recordId="r1" shop={shop} nextEvent={null} />);
    fireEvent.click(screen.getByRole("button", { name: "この案内を閉じる" }));

    expect(refreshPrefetchedPages).toHaveBeenCalledTimes(1);
  });
});

