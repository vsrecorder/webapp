/*
 * サーバ(ページ)が取って渡した値が「取りたて」かどうかを、ブラウザ側で見分ける。
 *
 * ページが渡した値は、描画結果ごと Next のルータキャッシュに残る。ブラウザの「戻る」は古さに
 * 関わらずそれを出し、リンクでの遷移も staleTimes.dynamic(15 秒)のあいだは使い回す。古い値を
 * 出したままにしたくない部品は、マウント直後に裏で取り直していた。ただ、それだとサーバが
 * たったいま取った値のときも、同じものをもう一度取りに行く(ページを開くたびに2往復)。
 *
 * サーバが値を取った時刻(fetchedAt)を一緒に渡してもらい、次の両方を満たすときだけ
 * 「取りたて」と答える。どちらかでも外れたら、呼び出し側はこれまでどおり取り直す。
 *
 *   1. この画面を開いてから、その時刻の値を使うのが初めて
 *      ルータキャッシュが使い回した描画結果は、前に使ったときと同じ時刻を持っている。
 *      サーバとブラウザの時計を比べないので、時計のずれに左右されない
 *   2. その時刻が、ブラウザの時計で見て今に近い
 *      先読みされたまま使われずに残っていた描画結果は、1 に掛からないので、こちらで外す。
 *      ブラウザの時計が大きくずれている端末では、いつも外れる(=これまでどおり取り直す)
 *
 * 判定は安全な側(取り直す側)に倒してある。誤って「取りたて」と答えるのは、初めて使う描画結果が
 * 実は古く、かつブラウザの時計が同じだけ遅れているときだけ。
 */

/** 「今に近い」とみなす幅。ページの応答が届いて描画されるまでの時間と、時計の小さなずれを見込む */
export const SERVER_SNAPSHOT_FRESH_MS = 30_000;

// この画面(SPA のセッション)で使ったことのある値。再読み込みで空になる
const used = new Set<string>();

/**
 * サーバが渡した値を使うことを記録し、それが取りたてかを返す。
 *
 * マウントのときだけでなく、マウント中に値が差し替わったとき(router.refresh)にも呼ぶこと
 * (差し替わった描画結果もルータキャッシュに残り、あとで「戻る」で使い回されるため)。
 *
 * @param key どの値か(部品ごとに決める名前)
 * @param fetchedAt サーバが取った時刻(ミリ秒)。分からないときは null(取りたてとは答えない)
 */
export function noteServerSnapshot(
  key: string,
  fetchedAt: number | null | undefined,
  now: number = Date.now(),
): boolean {
  if (typeof fetchedAt !== "number" || !Number.isFinite(fetchedAt)) return false;

  const id = `${key}:${fetchedAt}`;
  const firstUse = !used.has(id);
  used.add(id);

  return firstUse && Math.abs(now - fetchedAt) <= SERVER_SNAPSHOT_FRESH_MS;
}

/** テスト用: 使った記録を空にする(ページの再読み込みに当たる) */
export function resetServerSnapshotsForTest(): void {
  used.clear();
}
