// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";

// カードの中身は NextStepCard のテストで見る。ここは出す・出さないだけを見る
vi.mock("@app/components/organisms/NextStep/NextStepCard", () => ({
  default: ({ onDismiss }: { onDismiss: () => void }) => (
    <div>
      次に向けてのカード
      <button onClick={onDismiss}>閉じる</button>
    </div>
  ),
}));

import { MatchType } from "@app/types/match";
import { RecordGetByIdResponseType } from "@app/types/record";
import { NEXT_STEP_DISMISSED_KEY } from "@app/utils/nextStep";

import RecordNextStepCard from "./RecordNextStepCard";

const RECORD_ID = "01M2J6M2XH8JVG6VZT4RF889TE";

// 後日まとめて入力した記録(開催日が昨日以前)。対戦が1つでもあれば出してよい場面になる
const record = {
  id: RECORD_ID,
  event_date: "2026-01-10T15:00:00.000Z",
  created_at: "2026-01-12T03:00:00.000Z",
} as unknown as RecordGetByIdResponseType;

let seq = 0;
function match(victory: boolean): MatchType {
  seq++;
  return {
    id: `m${seq}`,
    created_at: "2026-01-12T03:00:00.000Z",
    victory_flg: victory,
    draw_flg: false,
    default_victory_flg: false,
    default_defeat_flg: false,
    opponents_deck_info: "サーナイトex",
    memo: "",
    pokemon_sprites: [],
  } as unknown as MatchType;
}

const losing = () => [match(true), match(false), match(false)];
const winning = () => [match(true), match(true), match(false)];

type Responses = {
  nextGym?: unknown;
  nextStep?: unknown;
};

function stubFetch({ nextGym = { show: false }, nextStep }: Responses = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const body = url.startsWith("/api/users/next_gym_prompt")
      ? nextGym
      : url.startsWith("/api/users/next_step")
        ? (nextStep ?? { show: true, record_id: RECORD_ID, deck: null, archetypes: [] })
        : null;

    return { ok: body !== null, json: async () => body } as Response;
  });
  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

function calledUrls(fetchMock: ReturnType<typeof stubFetch>): string[] {
  return fetchMock.mock.calls.map((call) => String(call[0]));
}

function renderCard(matches: MatchType[] | null) {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <RecordNextStepCard record={record} matches={matches} onWriteNextTry={vi.fn()} />
    </SWRConfig>,
  );
}

// 出さないことを確かめる前に、取得が落ち着くのを待つ
async function settle(fetchMock: ReturnType<typeof stubFetch>, count: number) {
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(count));
  await new Promise((resolve) => setTimeout(resolve, 20));
}

describe("RecordNextStepCard", () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = "nextGymPromptDismissed=; max-age=0; path=/";
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("勝ち越せなかった記録で、案Aが出ないときに出す", async () => {
    const fetchMock = stubFetch();
    renderCard(losing());

    expect(await screen.findByText("次に向けてのカード")).toBeTruthy();
    expect(calledUrls(fetchMock)).toEqual([
      `/api/users/next_gym_prompt?record_id=${RECORD_ID}`,
      `/api/users/next_step?record_id=${RECORD_ID}`,
    ]);
  });

  it("案Aが出るあいだは出さず、API にも聞かない", async () => {
    const fetchMock = stubFetch({
      nextGym: { show: true, record_id: RECORD_ID, shop: null, next_event: null },
    });
    renderCard(losing());

    await settle(fetchMock, 1);
    expect(screen.queryByText("次に向けてのカード")).toBeNull();
  });

  it("勝ち越した記録には出さず、API にも聞かない", async () => {
    const fetchMock = stubFetch();
    renderCard(winning());

    await settle(fetchMock, 1);
    expect(screen.queryByText("次に向けてのカード")).toBeNull();
  });

  it("始めたばかりでない人(API が show:false)には出さない", async () => {
    const fetchMock = stubFetch({ nextStep: { show: false } });
    renderCard(losing());

    await settle(fetchMock, 2);
    expect(screen.queryByText("次に向けてのカード")).toBeNull();
  });

  it("対戦一覧が取れていないあいだは何もしない", async () => {
    const fetchMock = stubFetch();
    renderCard(null);

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText("次に向けてのカード")).toBeNull();
  });

  it("× で閉じたら消え、その記録では次に開いても出さない", async () => {
    stubFetch();
    renderCard(losing());

    fireEvent.click(await screen.findByRole("button", { name: "閉じる" }));

    await waitFor(() => expect(screen.queryByText("次に向けてのカード")).toBeNull());
    expect(JSON.parse(localStorage.getItem(NEXT_STEP_DISMISSED_KEY) ?? "[]")).toEqual([RECORD_ID]);

    // 開き直し
    cleanup();
    const fetchMock = stubFetch();
    renderCard(losing());

    await settle(fetchMock, 1);
    expect(screen.queryByText("次に向けてのカード")).toBeNull();
  });

  it("別の記録で閉じていても、この記録には出す", async () => {
    localStorage.setItem(NEXT_STEP_DISMISSED_KEY, JSON.stringify(["another-record"]));
    stubFetch();
    renderCard(losing());

    expect(await screen.findByText("次に向けてのカード")).toBeTruthy();
  });
});
