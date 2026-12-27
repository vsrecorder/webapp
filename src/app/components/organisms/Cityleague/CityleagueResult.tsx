"use client";

import { useEffect, useRef, useState } from "react";

import NextLink from "next/link";

import { Card, CardHeader, CardBody, CardFooter } from "@heroui/react";
import { Chip } from "@heroui/react";
import { Link as HeroLink } from "@heroui/react";

//import { A11y, Autoplay, Navigation, Pagination, Scrollbar } from "swiper/modules";
import { A11y, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";
import "swiper/css/scrollbar";

import CityleagueInfoChip from "@app/components/organisms/Cityleague/CityleagueInfoChip";
import CityleagueLogo from "@app/components/organisms/Cityleague/CityleagueLogo";
import CityleagueResultCard from "@app/components/organisms/Cityleague/CityleagueResultCard";
import { CityleagueResultSkeleton } from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultSkeleton";
import FetchErrorBox from "@app/components/molecules/FetchErrorBox";

import { CityleagueResultType } from "@app/types/cityleague_result";
import { DeckArchetypeMap } from "@app/types/deck_archetype";
import {
  OfficialEventGetByIdResponseType,
  OfficialEventListItemType,
} from "@app/types/official_event";
import { isCityleagueListRank } from "@app/utils/cityleagueRank";
import { isDeckArchetypeSeason } from "@app/utils/deckArchetype";
import { rememberCityleagueResult } from "@app/utils/cityleagueResultSkeletonHint";
import { cityleagueShopLabel } from "@app/utils/cityleagueShopName";
import { formatJSTDateWithWeekday } from "@app/utils/date";
import { useClientValue } from "@app/hooks/useClientValue";
import { useHydrated } from "@app/hooks/useHydrated";
import { markCityleagueResultScrollTarget } from "@app/utils/cityleagueScrollRestore";
import { useSeededResource } from "@app/hooks/useSeededResource";

function isIntersectionObserverMissing(): boolean {
  return typeof IntersectionObserver === "undefined";
}

async function fetchOfficialEventById(id: number) {
  try {
    const res = await fetch(`/api/official_events/${id}`, {
      cache: "no-store",
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      throw new Error("Failed to fetch");
    }

    const ret: OfficialEventGetByIdResponseType = await res.json();

    return ret;
  } catch (error) {
    throw error;
  }
}

type Props = {
  event_result: CityleagueResultType;
  /*
   * 呼び出し側が既に公式イベント情報を持っている場合に渡す。渡されたときは
   * /api/official_events/{id} の個別フェッチを行わない。一覧ページでは
   * カードごとに個別フェッチするとN+1(1日分で数十本)になるため、
   * CityleagueResults 側が日単位の一覧APIでまとめて取得して配ってくる。
   */
  official_event?: OfficialEventListItemType;
  /*
   * 入賞デッキの種類(バトラボのデッキ分類)。デッキコードで引く。
   *
   * 一覧(CityleagueResults)が 1 日ぶんをまとめて取得して配ってくる。渡されなかった
   * (取れなかった・提供範囲より前のシーズン)デッキは、カードが種類の行を出さない。
   */
  deck_archetypes?: DeckArchetypeMap;
  /*
   * 入賞スライドを最初から全部描くか。
   *
   * 一覧では画面に近づくまで2位以下を描かない(下の showAllSlides)。一方モーダルのように
   * 「開いた時点で見るために出すもの」では待つ意味が無く、ページネーションの点の数が
   * 開いた直後に 1 個から 8 個へ変わって見えてしまう。そこでは最初から全部描く。
   */
  eagerAllSlides?: boolean;
  /*
   * 個別ページへ進む直前に呼ぶ。渡さなければ一覧(CityleagueResults)の戻り位置を控える。
   * 一覧以外の場所(開催日ページ)は、自分の戻り位置の控えに差し替える(理由は cityleagueScrollRestore)。
   */
  onOpenDetail?: () => void;
  /*
   * 画面に近づくまで Swiper を作らず、同じ形の HTML で優勝の1枚だけを置いておくか。
   *
   * Swiper は作るときに枠の幅を読み、その都度レイアウトの計算を強いる。開催日ページは1つのタブに
   * 30件を超えるカードを最初から並べるので、全部の Swiper が続けて作られ、本番ビルド・CPU 4倍の
   * 実測(2026-10-29、10/18 の 35件)でハイドレーション直後に 0.2 秒の長いタスクになっていた。
   * 置いておく HTML は Swiper がサーバ描画で出すものと同じ(swiper / swiper-wrapper / swiper-slide と
   * 空の swiper-pagination)なので、差し替えても見た目は変わらない。
   */
  deferSwiper?: boolean;
};

/*
 * 入賞カードのうち、最初から描くのは何枚か。
 *
 * Swiper は1枚目(優勝)しか画面に映さないので、初期表示に要るのはここまで。
 */
const EAGER_SLIDE_COUNT = 1;

// 何ピクセル手前で残りのスライドを用意し始めるか。スクロールで近づいてから
// 描き始めても間に合うよう、画面の高さ程度は先回りする。
const SLIDE_PRELOAD_MARGIN = "600px";

// 現在時刻(ミリ秒)。描画中に直接呼ばないよう、初期化子から呼ぶ用の包み
function currentTimeMs(): number {
  return Date.now();
}

/*
 * 開催から36時間以内のイベントに付ける New のしるし。
 *
 * 時計に依る判定なので、ハイドレーションが済むまでは出さない。このカードはサーバ描画され、
 * サーバの「いま」とクライアントの「いま」は別物なので、境界に乗ったイベントで有無が食い違う
 * (戻る操作ではサーバ描画の結果がそのまま使い回されるため、サーバ側の「いま」が何時間も
 * 古いまま描かれる経路もある)。不一致になると React は DOM を直さないので、出るはずの
 * しるしが出ないまま固まる。
 *
 * 開催日の右に置く。以前はリーグ区分などのチップの末尾に置いていたので、幅 360px 前後では
 * 2行目へ折り返し、ハイドレーション後に付いた瞬間、表示済みのカードが 28px 下へ動いていた。
 * 開催日の行(16px)に収まる大きさにしてあり、有無でカードの高さが変わらない(骨格とも揃う)。
 *
 * 判定ごとカードから切り出しているのは、ハイドレーション後の描き直しをこの小さな部品だけに
 * 留めるため。カード側に置くと、結果一覧(実測で21枚)の Swiper ごと描き直すことになる。
 */
function NewChip({ date }: { date: Date }) {
  const hydrated = useHydrated();
  // 「いま」はマウント時に確定させる(描画のたびに取り直すと、境界付近で出たり消えたりする)
  const [nowMs] = useState(() => currentTimeMs());

  if (!hydrated) return null;

  const diffInHours = (nowMs - new Date(date).getTime()) / (1000 * 60 * 60);
  if (diffInHours > 36) return null;

  return (
    <Chip
      size="sm"
      radius="md"
      classNames={{
        base: "h-4 min-w-0 px-1 bg-linear-to-br from-indigo-500 to-pink-500 border-small border-white/50",
        content: "px-0.5 text-[0.625rem] font-bold leading-none drop-shadow-xs shadow-black text-white",
      }}
      variant="solid"
    >
      New
    </Chip>
  );
}

export default function CityleagueResult({
  event_result,
  official_event,
  deck_archetypes,
  eagerAllSlides = false,
  onOpenDetail,
  deferSwiper = false,
}: Props) {
  // 公式イベント情報。親からイベント情報が渡されていれば取得は不要(鍵を無しにする)。
  // 失敗時は retry(FetchError のリロード)でこのイベントだけ取り直す
  const {
    data: fetchedEvent,
    loading,
    error,
    retry: loadEvent,
  } = useSeededResource(
    official_event ? null : event_result.official_event_id,
    fetchOfficialEventById,
  );

  const event = official_event ?? fetchedEvent;

  /*
   * 2位以下のスライドを描くかどうか。カードが画面に近づいてから true にする。
   *
   * 1イベントに最大8人分の入賞カードが入り、1日ぶんの一覧では 21×8=168 枚になる。
   * 全部を最初から描くと DOM が 5,072 ノードに膨らみ、ハイドレーションが終わって
   * 操作できるようになるまで 3.9 秒かかっていた(本番ビルド・CPU4倍の実測)。
   * 最初に見えるのは各カードの優勝ぶん1枚だけなので、残りは近づいてから足す
   * (実測: ハイドレーション完了 3.9秒 → 1.6秒、DOM 5,072 → 2,257、HTML 987KB → 529KB)。
   *
   * 初期値は呼び出し側と揃うので(サーバ・ブラウザとも eagerAllSlides)、
   * ハイドレーションの不一致は起きない。
   */
  const [nearViewport, setNearViewport] = useState(eagerAllSlides);
  // 対応していない環境では出し惜しみせず全部描く(表示が欠けるより遅い方がまし)
  const observerMissing = useClientValue(isIntersectionObserverMissing, false);
  const showAllSlides = nearViewport || observerMissing;
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showAllSlides) return;

    const el = cardRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;

        setNearViewport(true);
        observer.disconnect();
      },
      { rootMargin: SLIDE_PRELOAD_MARGIN },
    );

    observer.observe(el);

    return () => observer.disconnect();
  }, [showAllSlides]);

  // デッキの種類の行を取るか。種類が付くシーズンの大会だけ取る。骨格のほか、デッキコードの無い入賞
  // (unknown の 2 枠＋「デッキコード未掲載」)を出すかの判定にも使う
  const withDeckArchetype = isDeckArchetypeSeason(event_result.cityleague_schedule_id);

  // 読み込み中の骨格。失敗したときの高さの型枠にも使う
  const skeleton = (
    <CityleagueResultSkeleton
      withDeckArchetype={withDeckArchetype}
      leagueType={event_result.league_type}
    />
  );

  if (loading) return skeleton;

  if (error) {
    // 骨格・実体と同じ高さで出す(一覧に並ぶので、欠けると下の行がずれる)
    return (
      <FetchErrorBox
        sizer={skeleton}
        onRetry={loadEvent}
        compact
      />
    );
  }

  if (!event) {
    return;
  }

  const date = formatJSTDateWithWeekday(event.date);

  // 9位以下は一覧に載せない(個別ページで見せる)。近づくまでは先頭だけ描く
  const rankedResults = event_result.results.filter((result) =>
    isCityleagueListRank(result.rank),
  );
  const slideResults = showAllSlides
    ? rankedResults
    : rankedResults.slice(0, EAGER_SLIDE_COUNT);

  // 受け取ったイベント情報は書き換えない。CityleagueResults が日単位でまとめて取得した
  // 一覧をカード間で共有しているため、書き換えると共有しているオブジェクトを壊す。
  const shopName = cityleagueShopLabel(event.shop_name);

  return (
    <div className="" ref={cardRef}>
      <Card className="pt-3 w-full">
        <CardHeader className="pt-0 pb-0 px-3 flex-col items-start gap-0.5">
          {/* 両端配置 */}
          <div className="flex items-center justify-between w-full">
            <div>
              <small className="font-bold text-default-400">{event.title}</small>
              <div className="flex items-center gap-1.5 font-bold text-tiny text-default-500">
                <span>{date}</span>
                <NewChip date={event.date} />
              </div>
              <div className="pt-1 pb-1 font-bold text-[0.8125rem]">{shopName}</div>
              <div>
                <div className="flex flex-wrap items-start gap-1 pt-0.5">
                  <CityleagueInfoChip>{event.league_title}リーグ</CityleagueInfoChip>
                  <CityleagueInfoChip>{event.prefecture_name}</CityleagueInfoChip>
                  <CityleagueInfoChip>『{event.environment_title}』</CityleagueInfoChip>
                </div>
              </div>
            </div>

            <div className="z-0 shrink-0 translate-x-1 -translate-y-5">
              <HeroLink
                isExternal
                href={`https://players.pokemon-card.com/event/detail/${event.id}/result`}
              >
                <CityleagueLogo alt="シティリーグ" />
              </HeroLink>
            </div>
          </div>
        </CardHeader>
        <CardBody className="px-0 py-1">
          {deferSwiper && !showAllSlides ? (
            <div>
              <div className="swiper">
                <div className="swiper-wrapper">
                  {slideResults.map((result, index) => (
                    <div key={index} className="swiper-slide px-2 pt-2 pb-10">
                      <CityleagueResultCard
                        result={result}
                        date={event_result.date}
                        deckArchetype={deck_archetypes?.[result.deck_code]}
                        withDeckArchetype={withDeckArchetype}
                      />
                    </div>
                  ))}
                </div>
                <div className="swiper-pagination" />
              </div>
            </div>
          ) : (
            <div>
              <Swiper
                modules={[A11y, Pagination]}
                slidesPerView={"auto"}
                centeredSlides={true}
                loop={false}
                speed={500}
                pagination={{
                  clickable: true,
                }}
              >
                {slideResults.map((result, index) => (
                  <SwiperSlide key={index} className="px-2 pt-2 pb-10">
                    <CityleagueResultCard
                      result={result}
                      date={event_result.date}
                      deckArchetype={deck_archetypes?.[result.deck_code]}
                      withDeckArchetype={withDeckArchetype}
                    />
                  </SwiperSlide>
                ))}
              </Swiper>
            </div>
          )}
        </CardBody>
        <CardFooter className="pt-1 pb-2">
          <div>
            {/*
              as={NextLink}: 素の<a>のままだと詳細ページへの遷移がフルページロードになり、
              戻るときもブラウザがドキュメントを取り直す(実測で1回の「戻る」につき
              180件前後のリクエストが再発行される)。クライアント遷移にすることで
              戻りはNext.jsのルーターが処理し、ブラウザのドキュメントキャッシュを引かない。
            */}
            <HeroLink
              as={NextLink}
              showAnchorIcon
              underline="always"
              href={`/cityleague_results/${event.id}`}
              className="text-xs"
              onPress={() => {
                // 個別ページの骨格を、この大会の形(店舗名・入賞の人数など)に合わせる
                rememberCityleagueResult(event, event_result, deck_archetypes);

                if (onOpenDetail) {
                  onOpenDetail();
                  return;
                }

                // 個別ページから戻ってきたとき、対象カードまで自動スクロールするための保存
                markCityleagueResultScrollTarget(
                  event_result.official_event_id,
                  event_result.league_type,
                );
              }}
            >
              {/*
                見た目の文言はどのカードも同じなので、どの大会の結果かを読み上げ用に補う。
                一覧には同じ文言のリンクがカードの数だけ並び(一覧で 18 本、開催日ページでは
                その日の会場の数)、リンクの文言だけでは行き先が区別できなかった
                (読み上げでも、リンクを読む検索エンジンにとっても)。
              */}
              <span>
                このイベント結果の詳細ページを見る
                <span className="sr-only">
                  （{event.shop_name}・{event.prefecture_name}）
                </span>
              </span>
            </HeroLink>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
