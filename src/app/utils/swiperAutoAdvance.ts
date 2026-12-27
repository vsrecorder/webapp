/*
 * Swiper の自動送り(一定時間ごとに次のスライドへ進める)を、タイマー1本で行う。
 *
 * Swiper 付属の Autoplay モジュールは使わない。あのモジュールは、動かしている間じゅう
 * requestAnimationFrame を回し続ける(残り時間を autoplayTimeLeft として毎フレーム知らせるため。
 * スライドが止まっている間も、画面の外にあっても、タブが display:none でも回る)。
 * ブラウザは rAF のたびにメインスレッドで 1 フレームを作り、そのとき動いている CSS アニメーション
 * (骨格の shimmer など)のスタイルもすべて計算し直す。ホームでは、本番ビルド・CPU 4 倍絞りの実測
 * (2026-12-28)で、何もしていない 3 秒のうち約 1.6 秒がこの維持に消えていて、下部ナビのタップの応答が
 * ほかのページの 40〜80ms に対して 100〜200ms かかっていた(Search Console の INP の指摘の一因)。
 *
 * ここでは「待つ → 送る → 送り終わりを待つ」を setTimeout だけで回す。止まっている間は何も動かない。
 *
 *   - 送る間隔は Autoplay と同じ(送り終わってから delay 後に次を送る)
 *   - 最後のスライドまで来たら先頭へ戻す(loop を使わない Autoplay の既定と同じ)
 *   - 指で触れている間は送らず、離してから delay 後に再開する
 *   - 見えていない・モーダルを開いているなどで止めたいときは、呼び出し側が setActive(false) にする
 */

// Swiper のインスタンスのうち、ここで使うものだけ(テストで差し替えられるように絞る)
export type AutoAdvanceSwiper = {
  destroyed?: boolean;
  // 最後のスライドにいるか
  isEnd: boolean;
  // スライドが1画面に収まっていて送る先が無いか
  isLocked?: boolean;
  slideNext: (speed?: number) => unknown;
  slideTo: (index: number, speed?: number) => unknown;
  on: (event: AutoAdvanceEvent, handler: () => void) => unknown;
  off: (event: AutoAdvanceEvent, handler: () => void) => unknown;
};

type AutoAdvanceEvent = "touchStart" | "touchEnd" | "transitionEnd";

type Options = {
  // 送り終わってから次を送るまでの時間(ms)
  delay: number;
  // 1回の送りにかける時間(ms)
  speed: number;
};

export type AutoAdvanceController = {
  // 送ってよい状態かを切り替える(見えているか・モーダルを開いていないか、など)
  setActive: (active: boolean) => void;
  // タイマーとイベントの購読を片付ける
  destroy: () => void;
};

export function createAutoAdvance(
  swiper: AutoAdvanceSwiper,
  { delay, speed }: Options,
): AutoAdvanceController {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active = false;
  let touching = false;

  const clear = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
  };

  const canRun = () => active && !touching && !swiper.destroyed;

  const schedule = (wait: number) => {
    clear();
    if (!canRun()) return;
    timer = setTimeout(tick, wait);
  };

  function tick() {
    timer = undefined;
    if (!canRun()) return;

    // 送る先が無い(スライドが1枚・全部が1画面に収まる)間は、送らずに次の機会を待つ
    if (!swiper.isLocked) {
      if (swiper.isEnd) {
        swiper.slideTo(0, speed);
      } else {
        swiper.slideNext(speed);
      }
    }

    // 送り終わり(transitionEnd)が来たら、そこから delay 後に組み直す(下の handleTransitionEnd)。
    // 送っている最中に親が display:none になるなどで送り終わりが届かないこともあるので、
    // 届かなくても止まらないよう、送りにかかる時間を足した先にも予約しておく
    schedule(speed + delay);
  }

  const handleTouchStart = () => {
    touching = true;
    clear();
  };

  const handleTouchEnd = () => {
    touching = false;
    schedule(delay);
  };

  const handleTransitionEnd = () => {
    schedule(delay);
  };

  swiper.on("touchStart", handleTouchStart);
  swiper.on("touchEnd", handleTouchEnd);
  swiper.on("transitionEnd", handleTransitionEnd);

  return {
    setActive(next) {
      if (active === next) return;
      active = next;
      if (next) {
        schedule(delay);
      } else {
        clear();
      }
    },
    destroy() {
      active = false;
      clear();
      swiper.off("touchStart", handleTouchStart);
      swiper.off("touchEnd", handleTouchEnd);
      swiper.off("transitionEnd", handleTransitionEnd);
    },
  };
}
