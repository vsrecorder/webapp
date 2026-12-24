// @vitest-environment jsdom
import { render, within } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, expect, it, vi } from "vitest";

import RecordTagSetting from "@app/components/organisms/Record/RecordTagSetting";
import { RecordGetByIdResponseType } from "@app/types/record";

afterEach(() => vi.unstubAllGlobals());

// 一覧を待つと、届いたときに折り返しの行が増えて、下の「戦績集計」がずれる
it("付与済みのタグは、タグ一覧が届く前から描く", () => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  const record = {
    id: "r1",
    tags: [{ id: "t1", name: "調整中", color: "", text_color: "", preset_flg: false }],
  } as unknown as RecordGetByIdResponseType;

  const { container } = render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <RecordTagSetting record={record} setRecord={() => {}} flat showDescription={false} />
    </SWRConfig>,
  );

  expect(within(container).getByText("調整中")).toBeTruthy();
});
