"use client";

import { useEffect, useRef } from "react";

import type { Swiper as SwiperInstance } from "swiper";

import { createAutoAdvance } from "@app/utils/swiperAutoAdvance";

type Options = {
  // 送り終わってから次を送るまでの時間(ms)
  delay: number;
  // 1回の送りにかける時間(ms)
  speed: number;
  // 呼び出し側の都合で止めたいとき(モーダルを開いている間など)
  paused?: boolean;
};

/*
 * Swiper を一定時間ごとに次のスライドへ送る(Swiper 付属の Autoplay の代わり。
 * 使わない理由と送り方は utils/swiperAutoAdvance.ts を参照)。
 *
 * 送るのは、利用者に見えている間だけにする。
 *
 *   - カルーセルが画面の外にある間・display:none の間(選ばれていないタブ)は送らない
 *   - タブやアプリが裏に回っている間は送らない
 *   - paused の間は送らない
 *
 * 見えていないカルーセルを送っても誰も見ていないうえ、送るたびにスタイルの計算と描画が走って、
 * 見ている側の操作の応答を遅らせる。
 *
 * swiper は onSwiper で受け取ったインスタンスを state に持って渡す(作り直されたら追従するため)。
 */
export function useSwiperAutoAdvance(
  swiper: SwiperInstance | null,
  { delay, speed, paused = false }: Options,
) {
  const pausedRef = useRef(paused);
  // 条件(見えているか・止められているか)から、送ってよいかを決め直す関数。Swiper があるあいだだけ入る
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!swiper || swiper.destroyed) return;

    const controller = createAutoAdvance(swiper, { delay, speed });
    const observerMissing = typeof IntersectionObserver === "undefined";
    // IntersectionObserver の無い環境では観測できないので、見えている扱いにする
    let inView = observerMissing;

    const sync = () => {
      controller.setActive(inView && document.visibilityState === "visible" && !pausedRef.current);
    };
    syncRef.current = sync;

    let observer: IntersectionObserver | undefined;
    if (!observerMissing) {
      observer = new IntersectionObserver((entries) => {
        inView = entries[entries.length - 1].isIntersecting;
        sync();
      });
      observer.observe(swiper.el);
    }
    document.addEventListener("visibilitychange", sync);
    sync();

    return () => {
      syncRef.current = null;
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
      controller.destroy();
    };
  }, [swiper, delay, speed]);

  useEffect(() => {
    pausedRef.current = paused;
    syncRef.current?.();
  }, [paused]);
}
