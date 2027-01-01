"use client";

import { useEffect } from "react";

/*
 * 実利用者の INP(押してから画面が変わるまでの時間)を測って /api/vitals へ送る。
 * 経緯と送る中身は utils/webVitalsReport、測り方は utils/webVitalsClient を参照。
 *
 * 計測の本体(web-vitals を含む)は、ページの load が済んで手が空いてから取り込む。
 * 読み込み直後はハイドレーションでメインスレッドが詰まっていて、そこへ処理を足すと
 * 測りたい応答そのものを遅くする。取り込む前の操作はブラウザが控えているので失われない。
 */
export default function WebVitalsReporter() {
  useEffect(() => {
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      const load = () => {
        if (cancelled) return;
        void import("@app/utils/webVitalsClient")
          .then((module) => module.startInpReporting())
          .catch(() => {
            // 計測が読み込めなくても画面には関係ない
          });
      };
      if ("requestIdleCallback" in window) {
        window.requestIdleCallback(load, { timeout: 3000 });
      } else {
        setTimeout(load, 1000);
      }
    };

    if (document.readyState === "complete") {
      start();
    } else {
      window.addEventListener("load", start, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", start);
    };
  }, []);

  return null;
}
