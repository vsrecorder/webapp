// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import {
  CityleagueDateHintProvider,
  CityleagueHubHintProvider,
  useCityleagueDateHint,
  useCityleagueHubHint,
} from "@app/components/organisms/Cityleague/Skeleton/CityleagueSkeletonHintProvider";

import {
  CityleagueDateHint,
  cityleagueDateSkeletonHint,
} from "@app/utils/cityleagueDateSkeletonHint";
import {
  cityleagueHubSkeletonHint,
  rememberCityleagueHub,
} from "@app/utils/cityleagueHubSkeletonHint";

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
