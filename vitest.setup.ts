import { afterEach } from "vitest";

/*
 * 全テスト共通の後始末。
 *
 * React はコミット後、useEffect の処理を scheduler(Node では setImmediate)に積む。
 * そのコールバックは先頭で window.event を読むため、テストが同期的に終わって
 * ファイルの実行が先に完了し jsdom が破棄されると、後から走って
 * "ReferenceError: window is not defined" の未処理エラーになる。tsc の直後など
 * 負荷が高いときだけ setImmediate が環境の破棄に追い越されるので、たまにしか出ない
 * (CreateDeckModal.test.tsx で実際に起きた)。
 *
 * 後始末は2つ。
 *
 * 1. 描画したものを外す(Testing Library の cleanup)。
 *    テストが終わったあとに届いた結果(待たなかった取得の完了など)で再描画が走ると、
 *    「描画 → useEffect の処理」と2周かかり、下の1周待ちでは流し切れない
 *    (useDeckUsageStats.test.tsx で実際に起きた。全体を tsc・eslint と同時に流したときだけ出た)。
 *    外しておけば、あとから結果が届いても描画は起きない。
 *    Testing Library は、afterEach がグローバルにあるときだけ自分で cleanup を登録する。
 *    このリポジトリは vitest のグローバルを使わないので、ここで登録する
 *    (各テストが自分で呼んでいても害はない。2回目は何もしない)。
 *    node 環境のテスト(document が無い)では読み込まない。
 *
 * 2. テストごとに1ティック待ち、積まれた作業を環境が生きているうちに流し切る。
 *    Testing Library を通さずに描画したもの(hydrateRoot など)のぶん。
 *    node 環境のテストにも入るが、setImmediate は Node にあるので害はない。
 *
 * afterEach は登録の逆順に走るので、これは各テストファイルの afterEach のあとに走る。
 */
const cleanup =
  typeof document === "undefined" ? undefined : (await import("@testing-library/react")).cleanup;

afterEach(async () => {
  cleanup?.();
  await new Promise<void>((resolve) => setImmediate(resolve));
});
