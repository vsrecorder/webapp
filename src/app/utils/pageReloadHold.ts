/*
 * 「いまページを読み込み直されると、取り返しがつかない表示」が出ている間の目印。
 *
 * 発行直後のアクセスキーは、その画面でしか見られない(サーバにはハッシュしか残らない)。
 * 表示している部品(CreateApiTokenModal)は、自分では router.refresh() も読み込み直しもしないが、
 * 画面の外の仕組みは止めていなかった。アップデート中の覆い(UpdateOverlay)は、復旧したときに
 * router.refresh() を呼び(取得に失敗すると Next がページ全体を読み込み直す)、計画メンテナンスと
 * 分かったときはページを読み込み直す。どちらもキーが消える。
 *
 * 表示する側は holdPageReload() で目印を置き、消すときに返り値を呼んで外す。
 * 読み込み直す側は isPageReloadHeld() を見て、置かれている間は見送る。
 *
 * 見送った router.refresh() は、目印を置いた側が外したあとで自分で呼ぶこと
 * (アクセスキーのカードは、発行のあとモーダルが閉じてから呼んでいる)。
 */
let holds = 0;

/** 目印を置く。返り値を呼ぶと外れる(2回呼んでも1回ぶんしか外れない) */
export function holdPageReload(): () => void {
  holds += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
  };
}

/** 読み込み直しを見送るべきか */
export function isPageReloadHeld(): boolean {
  return holds > 0;
}
