// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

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
  rememberCityleagueEvent,
} from "@app/utils/cityleagueResultSkeletonHint";

afterEach(cleanup);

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
});
