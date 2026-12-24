// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import useSWR, { mutate } from "swr";
import { afterEach, describe, expect, it } from "vitest";

import { DECK_OPTIONS_SWR_KEY, forgetDeckOptions } from "@app/utils/deckOptionsClient";

/*
 * デッキを登録・削除したあとに記録の作成を開いたとき、使用デッキの選択肢が変える前の一覧から
 * 始まらないこと。
 *
 * 本番と同じく SWR の既定のキャッシュを使う(画面をまたいで1つのキャッシュを共有する形)。
 */

type Deck = { id: string; name: string };

const OLD: Deck[] = [{ id: "d1", name: "前からあるデッキ" }];
const NEW: Deck[] = [{ id: "d2", name: "登録したばかりのデッキ" }, ...OLD];

// 記録の作成の選択肢と同じ持ち方: サーバ描画の一覧を fallbackData に渡し、裏で取り直す
function Options({ initial, fetcher }: { initial: Deck[]; fetcher: () => Promise<Deck[]> }) {
  const { data } = useSWR<Deck[]>(DECK_OPTIONS_SWR_KEY, fetcher, {
    revalidateOnFocus: false,
    fallbackData: initial,
  });

  return (
    <ul>
      {(data ?? []).map((deck) => (
        <li key={deck.id}>{deck.name}</li>
      ))}
    </ul>
  );
}

// 取り直しを待たせたままにして、最初の描画に何が出るかを見る
const never = () => new Promise<Deck[]>(() => {});

afterEach(async () => {
  cleanup();
  await mutate(() => true, undefined, { revalidate: false });
});

// 前に記録の作成を開いて、選択肢を取ってあった状態にする
async function visitedBefore() {
  await mutate(DECK_OPTIONS_SWR_KEY, OLD, { revalidate: false });
}

describe("forgetDeckOptions", () => {
  it("捨てなければ、前に取った一覧がサーバ描画の新しい一覧より先に出る(この不具合の形)", async () => {
    await visitedBefore();

    render(<Options initial={NEW} fetcher={never} />);

    expect(screen.queryByText("登録したばかりのデッキ")).toBeNull();
  });

  it("デッキを変えたあとに捨てておけば、次に開いたときはサーバ描画の新しい一覧から始まる", async () => {
    await visitedBefore();
    act(() => forgetDeckOptions());

    render(<Options initial={NEW} fetcher={never} />);

    expect(screen.getByText("登録したばかりのデッキ")).toBeTruthy();
  });

  it("選択肢を出している部品があれば、その場で取り直させる", async () => {
    let server = OLD;
    render(<Options initial={OLD} fetcher={async () => server} />);
    await waitFor(() => expect(screen.getByText("前からあるデッキ")).toBeTruthy());

    server = NEW;
    act(() => forgetDeckOptions());

    await waitFor(() => expect(screen.getByText("登録したばかりのデッキ")).toBeTruthy());
  });

  it("関係のない取得結果は捨てない", async () => {
    await mutate("/api/other", "残す", { revalidate: false });
    forgetDeckOptions();

    let kept: unknown;
    await mutate("/api/other", (current: unknown) => (kept = current), { revalidate: false });
    expect(kept).toBe("残す");
  });
});
