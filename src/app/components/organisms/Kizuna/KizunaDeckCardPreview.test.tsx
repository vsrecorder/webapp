// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import KizunaDeckCardPreview from "./KizunaDeckCardPreview";

/*
 * 「デッキ一覧では、こう見えます」の見本は、本物のカード(DeckCard)と同じ形であること。
 *
 * 見本だけ開閉ボタンが行の右端に残っていて、その分だけ文字の列が狭く、本物では収まる
 * 戦績が幅 390px でも「48戦30勝1…」と切れていた。レイアウトの寸法は jsdom では
 * 測れないので、切れの原因になった形(右端のボタン)が戻っていないことを構造で確かめる。
 */
describe("KizunaDeckCardPreview", () => {
  afterEach(cleanup);

  // 見本の戦績はリスト形式とギャラリー形式の両方に出る。先に出るのがリスト形式
  const listCard = () => ({ stats: screen.getAllByText("48戦30勝18敗")[0] });

  it("開閉ボタンはリスト形式・ギャラリー形式とも下端に出す", () => {
    render(<KizunaDeckCardPreview />);
    expect(screen.getAllByText("デッキコード・戦績を見る")).toHaveLength(2);
  });

  it("リスト形式の戦績の行には、戦績ときずなLv.のほかに幅を取るものを並べない", () => {
    render(<KizunaDeckCardPreview />);
    const { stats } = listCard();
    // 戦績の行 → 文字の列 → コンテンツ行(スプライト・勝率リング・文字の列)
    const contentRow = stats.parentElement!.parentElement!.parentElement!;
    expect(contentRow.children).toHaveLength(3);
    // 右端に丸いボタン(36px)を置いていた頃は 4 つ目の子として並んでいた
    expect(contentRow.lastElementChild).toBe(stats.parentElement!.parentElement);
  });

  it("狭い幅の詰め方は本物のカードと同じにする", () => {
    render(<KizunaDeckCardPreview />);
    const { stats } = listCard();
    const contentRow = stats.parentElement!.parentElement!.parentElement!;
    expect(contentRow.className).toContain("max-[359px]:gap-1.5");
    // 幅 360px 未満では「きずな」を省いて「Lv.」だけにする
    const kizunaLabel = Array.from(stats.parentElement!.querySelectorAll("span")).find(
      (el) => el.textContent === "きずな",
    );
    expect(kizunaLabel?.className).toContain("max-[359px]:hidden");
  });
});
