// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RecordingNowBarType } from "@app/types/recording_now";
import { MatchNextTryType } from "@app/types/match_next_try";
import { TagType } from "@app/types/tag";
import { OPEN_CREATE_MATCH_RECORD_ID } from "@app/utils/createMatchIntent";
import {
  RECORDING_BAR_HIDDEN_KEY,
  RECORDING_BAR_HIDDEN_MS,
  recordingBarHiddenValue,
} from "@app/utils/recordingNow";
import {
  recordSkeletonHint,
  rememberRecordIfUnknown,
  rememberRecordMatchCount,
} from "@app/utils/recordSkeletonHint";

const RECORD_ID = "01M2J6M2XH8JVG6VZT4RF889TE";

vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));

const { push, refresh, pathname } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  pathname: { current: "/decks" },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
  usePathname: () => pathname.current,
  // ルーターのキャッシュを捨てるサーバーアクションは、ここでは呼べずに失敗する(recordingNowClient が理由を見分ける)
  unstable_isUnrecognizedActionError: () => false,
}));

/*
 * 端末の今日の日付。既定は実行時の今日で、0時をまたぐテストだけ書き換えて描き直す。
 * 取得したときの日付(useRecordingNow)と今の日付(useTodayJST)が同じ時計を見るよう、
 * 日付の関数の側で差し替える。本物は0時のタイマーで描き直すが、ここでは rerender で代える。
 */
const { todayOverride } = vi.hoisted(() => ({
  todayOverride: { current: null as string | null },
}));
vi.mock("@app/utils/date", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@app/utils/date")>();
  return {
    ...actual,
    todayJSTDateString: () => todayOverride.current ?? actual.todayJSTDateString(),
  };
});

// jsdom は ResizeObserver を持たない。イベント名を流す ScrollingText が使う
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const RecordingNowBar = (
  await import("@app/components/organisms/Layout/RecordingNowBar")
).default;

const recording: RecordingNowBarType = {
  recordId: RECORD_ID,
  eventTitle: "ジムバトル",
  eventIconUrl: "https://example.test/icons/gym.png",
  eventKind: "official",
  venue: "カードショップ○○",
  total: 4,
  wins: 3,
  losses: 1,
  draws: 0,
  hasSummary: true,
  shape: {
    hasDeck: true,
    hasDeckCode: true,
    ignoreStats: false,
    eventKind: "official",
    showsRegulation: false,
    tags: [],
  },
  deck: { name: "リザードンex", pokemon_sprites: [{ id: "0006", position: 1 }] },
};

/*
 * SWR のキャッシュはグローバルなので、包まずに描くと前のテストの結果が残る。
 * テストごとに空のキャッシュを与え、間引きも無効にして必ず取りに行かせる。
 */
function renderBar() {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <RecordingNowBar />
    </SWRConfig>,
  );
}

function mockFetch(body: { recording: RecordingNowBarType | null }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => body })),
  );
}

describe("RecordingNowBar", () => {
  beforeEach(() => {
    pathname.current = "/decks";
    todayOverride.current = null;
    sessionStorage.clear();
    document.cookie = "recordingDismissed=; Path=/; Max-Age=0";
    push.mockClear();
    refresh.mockClear();
    mockFetch({ recording });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("記録中なら、イベント名・会場・勝敗と追加ボタンを出す", async () => {
    renderBar();

    // ScrollingText は溢れ判定用の不可視コピーも持つ(イベント名・会場とも)
    expect((await screen.findAllByText("ジムバトル")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("カードショップ○○").length).toBeGreaterThan(0);
    expect(screen.getByText("3勝1敗")).toBeTruthy();
    expect(screen.getByText("対戦追加")).toBeTruthy();
  });

  // ホームへ戻らずに、記録中の記録そのもの(戦績・メモ)を開けるようにする
  it("イベント名のあたりは記録詳細へのリンクで、操作ボタンはリンクの外にある", async () => {
    renderBar();

    const link = await screen.findByRole("link", { name: "ジムバトルの記録を開く" });
    expect(link.getAttribute("href")).toBe(`/records/${RECORD_ID}`);
    // 会場もリンクの中
    expect(link.textContent).toContain("カードショップ○○");
    // 押し分けを混ぜない
    expect(link.contains(screen.getByText("対戦追加"))).toBe(false);
    expect(link.contains(screen.getByText("記録終了"))).toBe(false);
  });

  /*
   * Tonamel・自由形式のイベントは会場を持たない。下段がボタンだけになるので、
   * 右へ寄せずに幅いっぱいへ広げ、ラベルも省略しない。
   */
  // ホームの記録中パネルと同じく、イベント名・会場の下に置く(記録詳細へのリンクの中)
  it("使用デッキをイベント情報の下に出す", async () => {
    renderBar();

    // デッキ名も溢れたら流す ScrollingText なので、不可視コピーを含めて数える
    expect((await screen.findAllByText("リザードンex")).length).toBeGreaterThan(0);

    const link = screen.getByRole("link", { name: "ジムバトルの記録を開く" });
    const text = link.textContent ?? "";
    expect(text).toContain("リザードンex");
    // 並びは イベント名 → 会場 → デッキ
    expect(text.indexOf("ジムバトル")).toBeLessThan(text.indexOf("カードショップ○○"));
    expect(text.indexOf("カードショップ○○")).toBeLessThan(text.indexOf("リザードンex"));
  });

  it("使用デッキが未登録なら、デッキの欄は出さない", async () => {
    mockFetch({ recording: { ...recording, deck: null } });
    renderBar();

    await screen.findAllByText("ジムバトル");
    expect(screen.queryByText("リザードンex")).toBeNull();
  });

  it("会場が無いイベントでも、追加ボタンは公式イベントと同じ形にする", async () => {
    mockFetch({ recording: { ...recording, venue: "", eventKind: "tonamel" } });

    renderBar();

    // 押す場所を種別で変えない。会場の行が無いぶんボタンは右へ寄る
    expect(await screen.findByText("対戦追加")).toBeTruthy();
    expect(screen.queryByText("カードショップ○○")).toBeNull();
  });

  it("イベントのアイコンを出す", async () => {
    const { container } = renderBar();
    await screen.findByText("対戦追加");

    // 1段目に使用デッキのスプライトも並ぶので、画像の中から探す
    const srcs = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));
    expect(srcs).toContain("https://example.test/icons/gym.png");
  });

  it("記録中でなければ何も出さない", async () => {
    mockFetch({ recording: null });

    const { container } = renderBar();

    await waitFor(() => expect(container.firstChild).toBeNull());
  });

  /*
   * ホームには上部に記録中カードもあるが、カードは画面の上にあって
   * 下までスクロールすると押せない。バーはどこにいても同じ位置にある。
   */
  it("ホームでも出す", async () => {
    pathname.current = "/";

    renderBar();

    expect((await screen.findAllByText("ジムバトル")).length).toBeGreaterThan(0);
  });

  it("記録作成ページでは出さない", async () => {
    pathname.current = "/records/create";

    const { container } = renderBar();

    await waitFor(() => expect(container.firstChild).toBeNull());
  });

  it("その記録の詳細ページでは出さない", async () => {
    pathname.current = `/records/${RECORD_ID}`;

    const { container } = renderBar();

    await waitFor(() => expect(container.firstChild).toBeNull());
  });

  it("別の記録の詳細ページでは出す", async () => {
    pathname.current = "/records/01OTHERRECORDIDXXXXXXXXXXXX";

    renderBar();

    expect((await screen.findAllByText("ジムバトル")).length).toBeGreaterThan(0);
  });

  it("「対戦」で記録詳細ページへ移り、着いた先で開くよう指示を残す", async () => {
    renderBar();

    fireEvent.click(await screen.findByText("対戦追加"));

    expect(sessionStorage.getItem(OPEN_CREATE_MATCH_RECORD_ID)).toBe(RECORD_ID);
    expect(push).toHaveBeenCalledWith(`/records/${RECORD_ID}`);
  });

  // 覚えた件数はテストをまたいで残るので、記録IDをテストごとに変える
  it("「対戦追加」で、遷移先の骨格のために対戦の件数を覚える", async () => {
    mockFetch({ recording: { ...recording, recordId: "bar-hint-1" } });
    renderBar();

    fireEvent.click(await screen.findByText("対戦追加"));

    expect(recordSkeletonHint("bar-hint-1").matchCount).toBe(4);
  });

  it("イベント名のリンクでも、対戦の件数を覚える", async () => {
    mockFetch({ recording: { ...recording, recordId: "bar-hint-2" } });
    renderBar();

    const link = await screen.findByRole("link", { name: "ジムバトルの記録を開く" });
    expect(recordSkeletonHint("bar-hint-2").matchCount).toBeUndefined();
    fireEvent.click(link);

    expect(recordSkeletonHint("bar-hint-2").matchCount).toBe(4);
  });

  it("集計が取れなかったときは、対戦の件数を覚えない（0件と混ぜない）", async () => {
    mockFetch({
      recording: { ...recording, recordId: "bar-hint-3", total: 0, hasSummary: false },
    });
    renderBar();

    fireEvent.click(await screen.findByText("対戦追加"));

    expect(recordSkeletonHint("bar-hint-3").matchCount).toBeUndefined();
  });

  it("使用デッキが未登録なら、骨格のためにそれも覚える", async () => {
    mockFetch({
      recording: { ...recording, recordId: "bar-hint-5", deck: null, shape: { ...recording.shape, hasDeck: false } },
    });
    renderBar();

    fireEvent.click(await screen.findByText("対戦追加"));

    expect(recordSkeletonHint("bar-hint-5").hasDeck).toBe(false);
  });

  it("集計対象外・タグも、骨格のために覚える", async () => {
    const tag = { id: "t1", name: "調整中", color: "", text_color: "", preset_flg: false };
    const shape = { ...recording.shape, ignoreStats: true, tags: [tag as unknown as TagType] };
    mockFetch({ recording: { ...recording, recordId: "bar-hint-8", shape } });
    renderBar();

    fireEvent.click(await screen.findByText("対戦追加"));

    expect(recordSkeletonHint("bar-hint-8")).toMatchObject({ ignoreStats: true, tags: [tag] });
  });

  it("前回の「次に試すこと」も、骨格のために覚える", async () => {
    const nextTries = [{ match_id: "m1", text: "ベンチを1枠あけておく" }] as MatchNextTryType[];
    mockFetch({ recording: { ...recording, recordId: "bar-hint-9", nextTries } });
    renderBar();

    fireEvent.click(await screen.findByText("対戦追加"));

    expect(recordSkeletonHint("bar-hint-9").nextTries).toEqual(nextTries);
  });

  it("使用デッキの取得に失敗しただけなら、未登録とは覚えない", async () => {
    mockFetch({ recording: { ...recording, recordId: "bar-hint-6", deck: null } });
    renderBar();

    fireEvent.click(await screen.findByText("対戦追加"));

    expect(recordSkeletonHint("bar-hint-6").hasDeck).toBe(true);
  });

  // 使用デッキを登録した直後は、バーの取り直しが終わるまで詳細ページで覚えたほうが新しい
  it("このタブで登録ありと覚えていれば、バーの「未登録」で上書きしない", async () => {
    rememberRecordIfUnknown("bar-hint-7", { hasDeck: true });
    mockFetch({
      recording: { ...recording, recordId: "bar-hint-7", deck: null, shape: { ...recording.shape, hasDeck: false } },
    });
    renderBar();

    fireEvent.click(await screen.findByText("対戦追加"));

    expect(recordSkeletonHint("bar-hint-7").hasDeck).toBe(true);
  });

  // 対戦を足した・消した直後は、バーの取り直しが終わるまで詳細ページで覚えた件数のほうが新しい
  it("このタブで覚えている件数があれば、バーの件数で上書きしない", async () => {
    rememberRecordMatchCount("bar-hint-4", 3);
    mockFetch({ recording: { ...recording, recordId: "bar-hint-4" } });
    renderBar();

    fireEvent.click(await screen.findByText("対戦追加"));

    expect(recordSkeletonHint("bar-hint-4").matchCount).toBe(3);
  });

  /*
   * 「記録を終える」は、この大会がもう終わったという意思表示。
   * ホームのカードと同じ cookie に書いて両方消す。
   */
  it("「記録を終える」で cookie に残し、ホーム側も取り直させる", async () => {
    renderBar();

    fireEvent.click(await screen.findByText("記録終了"));

    // 押し間違い防止に確認を挟む。ここではまだ何も起きない
    expect(document.cookie).not.toContain("recordingDismissed=2");

    // モーダル側の「記録を終える」を押して初めて終わる
    const confirmButtons = await screen.findAllByText("記録終了");
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    expect(decodeURIComponent(document.cookie)).toContain(`recordingDismissed=`);
    expect(decodeURIComponent(document.cookie)).toContain(RECORD_ID);
    expect(refresh).toHaveBeenCalled();
  });

  /*
   * 「×」はバーが邪魔なだけ。記録中であることは終わらせないので、
   * cookie には何も書かず、ホームのカードは残る。
   */
  it("「×」ではバーだけ引っ込み、記録は終わらせない", async () => {
    renderBar();
    await screen.findByText("対戦追加");

    fireEvent.click(screen.getByLabelText("このバーを閉じる"));

    await waitFor(() => expect(screen.queryByText("対戦追加")).toBeNull());
    expect(sessionStorage.getItem(RECORDING_BAR_HIDDEN_KEY)).toContain(RECORD_ID);
    // 記録を終えたことにはしない
    expect(document.cookie).not.toContain("recordingDismissed=2");
  });

  it("閉じた直後に開き直しても出さない", async () => {
    sessionStorage.setItem(
      RECORDING_BAR_HIDDEN_KEY,
      recordingBarHiddenValue(RECORD_ID, Date.now()),
    );

    const { container } = renderBar();

    await waitFor(() => expect(container.firstChild).toBeNull());
  });

  // 大会の合間に一度どけても、次の試合が終わる頃にはまた出ていてほしい
  it("閉じてから10分経っていれば出す", async () => {
    sessionStorage.setItem(
      RECORDING_BAR_HIDDEN_KEY,
      recordingBarHiddenValue(RECORD_ID, Date.now() - RECORDING_BAR_HIDDEN_MS - 1000),
    );

    renderBar();

    expect((await screen.findAllByText("ジムバトル")).length).toBeGreaterThan(0);
  });

  it("別の記録が記録中になれば、閉じた記憶は効かない", async () => {
    sessionStorage.setItem(
      RECORDING_BAR_HIDDEN_KEY,
      recordingBarHiddenValue("01OTHERRECORDIDXXXXXXXXXXXX", Date.now()),
    );

    renderBar();

    expect((await screen.findAllByText("ジムバトル")).length).toBeGreaterThan(0);
  });

  it("今日のイベントなら、帯以外の画面を暗くする", async () => {
    const { container } = renderBar();

    await screen.findAllByText("ジムバトル");
    expect(container.querySelector(".bottom-banner-dim")).toBeTruthy();
  });

  function stubRecording(body: RecordingNowBarType) {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ recording: body }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  // 今日の記録かはサーバが決める。端末の時計が日付単位でずれていても、届いたものは出す
  it("端末の日付がずれていても、記録中なら出す", async () => {
    todayOverride.current = "2026-11-10";
    stubRecording(recording);

    const { container } = renderBar();

    expect((await screen.findAllByText("ジムバトル")).length).toBeGreaterThan(0);
    expect(container.querySelector(".bottom-banner-dim")).toBeTruthy();
  });

  // 取得の結果は SWR が持ち続けるので、日付が変わったことはバー自身が見て消える
  it("開いたまま0時を迎えたら、バーも暗幕も消す", async () => {
    todayOverride.current = "2026-11-16";
    stubRecording(recording);

    // 取得の結果を持ったまま描き直す(キャッシュを作り直すと、日付と関係なく消えてしまう)
    const cache = new Map();
    const tree = () => (
      <SWRConfig value={{ provider: () => cache, dedupingInterval: 0 }}>
        <RecordingNowBar />
      </SWRConfig>
    );
    const { rerender, container } = render(tree());
    await screen.findAllByText("ジムバトル");
    expect(container.querySelector(".bottom-banner-dim")).toBeTruthy();

    // 同じ日のうちは描き直しても残る
    rerender(tree());
    expect(screen.queryAllByText("ジムバトル").length).toBeGreaterThan(0);

    todayOverride.current = "2026-11-17";
    rerender(tree());

    expect(screen.queryByText("ジムバトル")).toBeNull();
    expect(container.querySelector(".bottom-banner-dim")).toBeNull();
  });

  /*
   * 0時前に取った結果が SWR に残ったまま、0時過ぎにバーが付け直される場合(他の帯が出入り
   * して PwaBanners が描き直す・ページの移動など)。描いたときではなく取得したときの日付で
   * 判定するので、取り直しに失敗して昨日の結果しか無くても出さない。
   */
  it("0時過ぎに付け直しても、0時前に取った記録中は出さない", async () => {
    todayOverride.current = "2026-11-16";
    stubRecording(recording);

    const cache = new Map();
    const tree = () => (
      <SWRConfig value={{ provider: () => cache, dedupingInterval: 0 }}>
        <RecordingNowBar />
      </SWRConfig>
    );
    const first = render(tree());
    await screen.findAllByText("ジムバトル");
    first.unmount();

    todayOverride.current = "2026-11-17";
    const fetchMock = vi.fn(async () => {
      throw new Error("offline");
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(tree());

    expect(screen.queryByText("ジムバトル")).toBeNull();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText("ジムバトル")).toBeNull();
    expect(container.querySelector(".bottom-banner-dim")).toBeNull();
  });
});
