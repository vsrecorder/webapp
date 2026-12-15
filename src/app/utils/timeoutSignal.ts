/*
 * 待つ上限つきの AbortSignal を作る。
 *
 * AbortSignal.timeout は Safari 16 から。それより前のブラウザで呼ぶと TypeError になり、
 * 送る前に失敗する(トーストに「AbortSignal.timeout is not a function」と出ていた)。
 * 無いときは AbortController とタイマーで同じことをする。
 *
 * 時間切れのときの例外の名前は、どちらの経路でも TimeoutError に揃える
 * (utils/httpError.ts の errorMessageOf が、この名前を見て「応答がありませんでした」と伝える)。
 * abort() に理由を渡せないさらに古いブラウザ(Safari 15.3 以前)では AbortError になる。
 */
export function timeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }

  const controller = new AbortController();
  setTimeout(() => controller.abort(new DOMException("signal timed out", "TimeoutError")), ms);
  return controller.signal;
}
