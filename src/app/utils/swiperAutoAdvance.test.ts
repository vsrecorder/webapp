import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AutoAdvanceSwiper, createAutoAdvance } from "./swiperAutoAdvance";

// Swiper の代わり。イベントを手で起こせるようにしておく
function fakeSwiper(overrides: Partial<AutoAdvanceSwiper> = {}) {
  const handlers = new Map<string, Set<() => void>>();
  const swiper = {
    destroyed: false,
    isEnd: false,
    isLocked: false,
    slideNext: vi.fn(),
    slideTo: vi.fn(),
    on: vi.fn((event: string, handler: () => void) => {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(handler);
    }),
    off: vi.fn((event: string, handler: () => void) => {
      handlers.get(event)?.delete(handler);
    }),
    ...overrides,
  };
  const emit = (event: string) => handlers.get(event)?.forEach((handler) => handler());
  const listenerCount = () => [...handlers.values()].reduce((sum, set) => sum + set.size, 0);

  return { swiper, emit, listenerCount };
}

const OPTIONS = { delay: 1500, speed: 1000 };

describe("createAutoAdvance", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("動かしてよい状態になるまでは送らない", () => {
    const { swiper } = fakeSwiper();
    createAutoAdvance(swiper, OPTIONS);

    vi.advanceTimersByTime(10_000);

    expect(swiper.slideNext).not.toHaveBeenCalled();
  });

  it("delay 後に次のスライドへ送り、送り終わってから delay 後にまた送る", () => {
    const { swiper, emit } = fakeSwiper();
    const controller = createAutoAdvance(swiper, OPTIONS);
    controller.setActive(true);

    vi.advanceTimersByTime(1499);
    expect(swiper.slideNext).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(swiper.slideNext).toHaveBeenCalledTimes(1);
    expect(swiper.slideNext).toHaveBeenCalledWith(1000);

    // 送り終わり(1 秒後)から数えて delay 後
    vi.advanceTimersByTime(1000);
    emit("transitionEnd");
    vi.advanceTimersByTime(1499);
    expect(swiper.slideNext).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(swiper.slideNext).toHaveBeenCalledTimes(2);
  });

  it("送り終わりが届かなくても、送りにかかる時間と delay が過ぎたら次を送る", () => {
    const { swiper } = fakeSwiper();
    const controller = createAutoAdvance(swiper, OPTIONS);
    controller.setActive(true);

    vi.advanceTimersByTime(1500);
    expect(swiper.slideNext).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(2499);
    expect(swiper.slideNext).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(swiper.slideNext).toHaveBeenCalledTimes(2);
  });

  it("最後のスライドでは先頭へ戻す", () => {
    const { swiper } = fakeSwiper({ isEnd: true });
    const controller = createAutoAdvance(swiper, OPTIONS);
    controller.setActive(true);

    vi.advanceTimersByTime(1500);

    expect(swiper.slideNext).not.toHaveBeenCalled();
    expect(swiper.slideTo).toHaveBeenCalledWith(0, 1000);
  });

  it("送る先が無い間は送らず、送れるようになったら送る", () => {
    const { swiper } = fakeSwiper({ isLocked: true });
    const controller = createAutoAdvance(swiper, OPTIONS);
    controller.setActive(true);

    vi.advanceTimersByTime(10_000);
    expect(swiper.slideNext).not.toHaveBeenCalled();
    expect(swiper.slideTo).not.toHaveBeenCalled();

    swiper.isLocked = false;
    vi.advanceTimersByTime(2500);
    expect(swiper.slideNext).toHaveBeenCalledTimes(1);
  });

  it("止めている間は送らず、再開してから delay 後に送る", () => {
    const { swiper } = fakeSwiper();
    const controller = createAutoAdvance(swiper, OPTIONS);
    controller.setActive(true);

    vi.advanceTimersByTime(1000);
    controller.setActive(false);
    vi.advanceTimersByTime(10_000);
    expect(swiper.slideNext).not.toHaveBeenCalled();
    // 止めている間はタイマーを持たない
    expect(vi.getTimerCount()).toBe(0);

    controller.setActive(true);
    vi.advanceTimersByTime(1499);
    expect(swiper.slideNext).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(swiper.slideNext).toHaveBeenCalledTimes(1);
  });

  it("指で触れている間は送らず、離してから delay 後に送る", () => {
    const { swiper, emit } = fakeSwiper();
    const controller = createAutoAdvance(swiper, OPTIONS);
    controller.setActive(true);

    vi.advanceTimersByTime(1000);
    emit("touchStart");
    vi.advanceTimersByTime(10_000);
    expect(swiper.slideNext).not.toHaveBeenCalled();

    // 触れている間に送り終わりが来ても、離すまでは予約しない
    emit("transitionEnd");
    vi.advanceTimersByTime(10_000);
    expect(swiper.slideNext).not.toHaveBeenCalled();

    emit("touchEnd");
    vi.advanceTimersByTime(1499);
    expect(swiper.slideNext).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(swiper.slideNext).toHaveBeenCalledTimes(1);
  });

  it("破棄された Swiper には何もしない", () => {
    const { swiper } = fakeSwiper();
    const controller = createAutoAdvance(swiper, OPTIONS);
    controller.setActive(true);

    swiper.destroyed = true;
    vi.advanceTimersByTime(10_000);

    expect(swiper.slideNext).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("片付けるとタイマーも購読も残さない", () => {
    const { swiper, listenerCount } = fakeSwiper();
    const controller = createAutoAdvance(swiper, OPTIONS);
    controller.setActive(true);
    expect(listenerCount()).toBe(3);

    controller.destroy();

    expect(vi.getTimerCount()).toBe(0);
    expect(listenerCount()).toBe(0);
    vi.advanceTimersByTime(10_000);
    expect(swiper.slideNext).not.toHaveBeenCalled();
  });
});
