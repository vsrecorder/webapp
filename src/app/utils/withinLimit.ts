/*
 * 上限までに終わらなければ undefined(分からない)。失敗しても undefined。
 *
 * 骨格の手がかりのように、間に合わなければ無しで進めてよいものに使う。中で呼ぶ処理には、
 * 時間切れの合図を受け取らず、上流に繋ぎ直して待つものもあるので、外から打ち切る。
 */
export async function withinLimit<T>(
  promise: Promise<T>,
  signal: AbortSignal,
): Promise<T | undefined> {
  return Promise.race([
    promise.catch(() => undefined),
    new Promise<undefined>((resolve) => {
      if (signal.aborted) resolve(undefined);
      else signal.addEventListener("abort", () => resolve(undefined), { once: true });
    }),
  ]);
}
