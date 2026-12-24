// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Suspense, startTransition, use, useEffect, useState } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CityleagueDateHintProvider,
  CityleagueHubHintProvider,
  CityleagueResultHintProvider,
  useCityleagueDateHint,
  useCityleagueHubHint,
  useCityleagueResultHint,
} from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";

import {
  CityleagueDateHint,
  cityleagueDateSkeletonHint,
} from "@app/utils/cityleagueDateSkeletonHint";
import {
  cityleagueHubSkeletonHint,
  rememberCityleagueHub,
} from "@app/utils/cityleagueHubSkeletonHint";

import {
  cityleagueResultSkeletonHint,
  PAGE_GRACE_MS,
  prefetchCityleagueResultHint,
  rememberCityleagueEvent,
} from "@app/utils/cityleagueResultSkeletonHint";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const dateHint: CityleagueDateHint = {
  counts: [{ leagueTitle: "オープン", count: 4 }],
  leads: [],
};

function DateProbe({ dateParam }: { dateParam: string }) {
  return <p>{useCityleagueDateHint(dateParam)?.counts[0].count ?? "なし"}</p>;
}

function HubProbe({ href }: { href: string }) {
  const { title, count } = useCityleagueHubHint(href);
  return <p>{`${title}/${count}`}</p>;
}

describe("CityleagueDateHintProvider", () => {
  it("サーバの描画から手がかりを渡し、画面の記憶にも写す", () => {
    const page = (
      <CityleagueDateHintProvider dateParam="2026-12-20" hint={dateHint}>
        <DateProbe dateParam="2026-12-20" />
      </CityleagueDateHintProvider>
    );

    expect(renderToString(page)).toContain("4");
    expect(cityleagueDateSkeletonHint("2026-12-20")).toBeUndefined();

    render(page);
    expect(cityleagueDateSkeletonHint("2026-12-20")).toEqual(dateHint);
  });

  it("手がかりが無ければ、何も覚えない", () => {
    const { container } = render(
      <CityleagueDateHintProvider dateParam="2026-12-19" hint={undefined}>
        <DateProbe dateParam="2026-12-19" />
      </CityleagueDateHintProvider>,
    );

    expect(container.textContent).toBe("なし");
    expect(cityleagueDateSkeletonHint("2026-12-19")).toBeUndefined();
  });
});

describe("CityleagueHubHintProvider", () => {
  it("押した画面で覚えたことを優先し、無い項目をサーバの手がかりで補う", () => {
    const href = "/cityleague_results/seasons/2027s2";
    rememberCityleagueHub(href, { count: 10 });

    const { container } = render(
      <CityleagueHubHintProvider href={href} hint={{ title: "シーズン2" }}>
        <HubProbe href={href} />
      </CityleagueHubHintProvider>,
    );

    expect(container.textContent).toBe("シーズン2/10");
    expect(cityleagueHubSkeletonHint(href)).toEqual({ title: "シーズン2", count: 10 });
  });
});

describe("CityleagueResultHintProvider", () => {
  const event = {
    title: "シティリーグ2027 シーズン2",
    shop_name: "一覧で覚えた店",
    dateText: "2026年11月22日(日)",
    league_title: "シニア",
    prefecture_name: "東京都",
    environment_title: "ハドウシーカー",
  };
  const results = [
    { rank: 1, player_name: "優勝", deck_code: "a" },
    { rank: 2, player_name: "準優勝", deck_code: "" },
  ];

  function ResultProbe({ id }: { id: number }) {
    const hint = useCityleagueResultHint(id);
    return <p>{`${hint.event?.shop_name ?? "?"}/${hint.results?.length ?? "?"}`}</p>;
  }

  it("サーバが取った入賞(全員ぶん)を優先し、画面の記憶にも写す", () => {
    // リンクの一覧から来たときは、大会のことしか覚えていない
    rememberCityleagueEvent(501, event);

    const page = (
      <CityleagueResultHintProvider
        officialEventId={501}
        hint={{ event: { ...event, shop_name: "サーバが取った店" }, results }}
      >
        <ResultProbe id={501} />
      </CityleagueResultHintProvider>
    );

    expect(renderToString(page)).toContain("サーバが取った店/2");

    render(page);
    expect(cityleagueResultSkeletonHint(501).results).toEqual(results);
    expect(cityleagueResultSkeletonHint(501).event?.shop_name).toBe("サーバが取った店");
  });

  it("サーバの手がかりが無ければ、画面で覚えたことを使う", () => {
    rememberCityleagueEvent(502, event);

    const { container } = render(
      <CityleagueResultHintProvider officialEventId={502} hint={undefined}>
        <ResultProbe id={502} />
      </CityleagueResultHintProvider>,
    );

    expect(container.textContent).toBe("一覧で覚えた店/?");
  });

  // 応答を、こちらの好きな時点で返す
  function deferredFetch() {
    let arrive: (body: unknown) => void = () => {};
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          arrive = (body) => resolve({ ok: true, json: async () => body } as Response);
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    return (body: unknown) => arrive(body);
  }

  it("手がかりを取りに行っている最中は出るのを待ち、届いた手がかりで出る", async () => {
    // リンクの一覧から押した: 大会のことは覚えているが、入賞は知らない
    rememberCityleagueEvent(503, event);
    const arrive = deferredFetch();
    prefetchCityleagueResultHint(503);

    // 骨格は Suspense の fallback として出る。その外側(押す前の画面にあたる)が残る
    const { container } = await act(async () =>
      render(
        <Suspense fallback="押す前の画面">
          <ResultProbe id={503} />
        </Suspense>,
      ),
    );
    expect(container.textContent).toBe("押す前の画面");

    await act(async () => {
      arrive({ hint: { event: { ...event, shop_name: "サーバが取った店" }, results } });
      // 届いたあと、本体を待つ時間が過ぎるまでは出ない
      await new Promise((resolve) => setTimeout(resolve, PAGE_GRACE_MS / 2));
    });
    expect(container.textContent).toBe("押す前の画面");

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, PAGE_GRACE_MS / 2 + 30));
    });
    expect(container.textContent).toBe("サーバが取った店/2");
  });

  /*
   * 画面の遷移と同じ組み立て: 一覧 → (遷移) → 個別ページの Suspense。fallback が骨格で、中身が本体。
   * 骨格が画面に出た回数を数える。
   */
  function setupNavigation(id: number) {
    let arriveBody: () => void = () => {};
    const body = new Promise<void>((resolve) => {
      arriveBody = resolve;
    });
    const shown = { skeleton: 0 };

    function Skeleton() {
      const hint = useCityleagueResultHint(id);
      useEffect(() => {
        shown.skeleton += 1;
      }, []);
      return <p>{`骨格:${hint.results?.length ?? "?"}`}</p>;
    }
    function Body() {
      use(body);
      return <p>実体</p>;
    }
    function Screen() {
      const [page, setPage] = useState<"list" | "detail">("list");

      return page === "list" ? (
        <button onClick={() => startTransition(() => setPage("detail"))}>一覧</button>
      ) : (
        <Suspense fallback={<Skeleton />}>
          <Body />
        </Suspense>
      );
    }

    const { container } = render(<Screen />);

    return {
      container,
      shown,
      navigate: () => fireEvent.click(container.querySelector("button")!),
      arriveBody: () => arriveBody(),
    };
  }

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it("待っているあいだは押す前の画面のままで、本体が先に届けば骨格を出さずに実体が出る", async () => {
    const arrive = deferredFetch();
    prefetchCityleagueResultHint(505);
    const { container, shown, navigate, arriveBody } = setupNavigation(505);

    await act(async () => {
      navigate();
    });
    expect(container.textContent).toBe("一覧");

    // 手がかりが届いても、すぐには骨格を出さない
    await act(async () => {
      arrive({ hint: { event, results, deckNames: { a: "名前A" } } });
      await wait(PAGE_GRACE_MS / 3);
    });
    expect(container.textContent).toBe("一覧");

    // そのあいだに本体が届いた
    await act(async () => {
      arriveBody();
      await wait(0);
    });
    expect(container.textContent).toBe("実体");
    expect(shown.skeleton).toBe(0);
  });

  it("本体がなかなか届かなければ、届いた手がかりで骨格を出す", async () => {
    const arrive = deferredFetch();
    prefetchCityleagueResultHint(506);
    const { container, shown, navigate, arriveBody } = setupNavigation(506);

    await act(async () => {
      navigate();
    });
    await act(async () => {
      arrive({ hint: { event, results, deckNames: { a: "名前A" } } });
      await wait(PAGE_GRACE_MS + 30);
    });
    expect(container.textContent).toBe("骨格:2");
    expect(shown.skeleton).toBe(1);

    await act(async () => {
      arriveBody();
      await wait(0);
    });
    // React は出したばかりの骨格をすぐには消さないので、実体が出るまで待つ
    await act(async () => {
      await wait(400);
    });
    expect(container.textContent).toBe("実体");
  });

  it("押した時点で手がかりがもう届いていれば、骨格はすぐ出る", async () => {
    const arrive = deferredFetch();
    prefetchCityleagueResultHint(507);
    arrive({ hint: { event, results, deckNames: { a: "名前A" } } });
    await wait(0);
    const { container, navigate } = setupNavigation(507);

    await act(async () => {
      navigate();
    });

    expect(container.textContent).toBe("骨格:2");
  });

  it("URL から直接開いたとき(サーバの手がかりがある)は待たない", () => {
    deferredFetch();
    prefetchCityleagueResultHint(504);

    const { container } = render(
      <Suspense fallback="待ち">
        <CityleagueResultHintProvider officialEventId={504} hint={{ event, results }}>
          <ResultProbe id={504} />
        </CityleagueResultHintProvider>
      </Suspense>,
    );

    expect(container.textContent).toBe("一覧で覚えた店/2");
  });
});
