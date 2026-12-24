"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

import { useSeededResource } from "@app/hooks/useSeededResource";

import { Button, Card, CardBody, Spinner } from "@heroui/react";
import { LuImages, LuShare2 } from "react-icons/lu";
import { motion, useReducedMotion } from "framer-motion";

import FetchError from "@app/components/molecules/FetchError";
import FixedBackLinkBar from "@app/components/molecules/FixedBackLinkBar";
import LinkButton from "@app/components/molecules/LinkButton";
import PanelShareModal from "@app/components/organisms/Share/PanelShareModal";

import RecapCardPreview from "@app/components/organisms/Report/RecapCardPreview";
import { CARD_WIDTH } from "@app/components/organisms/Report/RecapCardFrame";
import RecapSummaryCard from "@app/components/organisms/Report/RecapSummaryCard";
import RecapDeckCard from "@app/components/organisms/Report/RecapDeckCard";
import RecapOpponentCard from "@app/components/organisms/Report/RecapOpponentCard";
import RecapStreakCard from "@app/components/organisms/Report/RecapStreakCard";
import RecapEventStampCard from "@app/components/organisms/Report/RecapEventStampCard";
import RecapOutroCard from "@app/components/organisms/Report/RecapOutroCard";
import RecapMonthlyCard from "@app/components/organisms/Report/RecapMonthlyCard";
import RecapMemorableEventsCard from "@app/components/organisms/Report/RecapMemorableEventsCard";
import RecapDeckListCard from "@app/components/organisms/Report/RecapDeckListCard";
import RecapMatchupCard from "@app/components/organisms/Report/RecapMatchupCard";
import RecapWinStreakCard from "@app/components/organisms/Report/RecapWinStreakCard";
import RecapTrophyCard from "@app/components/organisms/Report/RecapTrophyCard";

import { UserStatType } from "@app/types/user_stat";
import { DeckUsageStatType } from "@app/types/deck_usage_stat";
import { OpponentDeckUsageStatType } from "@app/types/opponent_deck_usage_stat";
import { UserStreakType } from "@app/types/streak";
import { UserStatHistoryType, UserStatMonthlyType } from "@app/types/user_stat_history";
import { YearReportExtrasType } from "@app/types/year_report";
import { UserStatHighlightsType } from "@app/types/user_stat_highlights";

import {
  fetchPeriodDeckEnv,
  envUsageRate,
  type PeriodDeckEnv,
} from "@app/utils/periodDeckEnv";
import {
  buildRecapAllPostText,
  buildRecapPostText,
  buildShareAllDescription,
  pickShareAllImageKinds,
  pickShareAllKinds,
  RECAP_DECK_LIST_KINDS,
  type RecapCardKind,
  type RecapDeckListItem,
  type RecapPostContext,
} from "@app/utils/recapPostText";
import { buildYearMonthly, shouldShowMonthlyCard } from "@app/utils/yearMonthly";
import { pickYearMatchups } from "@app/utils/yearMatchup";
import { yearWinStreak } from "@app/utils/yearWinStreak";
import { recapStreakVariant } from "@app/utils/recapStreak";
import {
  isPeriodEnded,
  periodQuery,
  periodTitle,
  periodValue,
  type RecapPeriod,
} from "@app/utils/recapPeriod";
import { todayJSTDateString } from "@app/utils/date";
import { eventStampsForReport } from "@app/utils/eventStamps";
import { EXCLUDE_DEFAULT_MATCHES_QUERY } from "@app/utils/excludeDefaultMatches";

// 1080×1350 をそのまま @4x で焼くと canvas 上限に近づき、生成も重くなる。
// @2x(2160×2700)で X のタイムラインには十分。
const SHARE_PIXEL_RATIO = 2;

type Props = {
  userId: string;
  period: RecapPeriod;
};

type RecapCard = {
  kind: RecapCardKind;
  node: ReactNode;
};

// その期間の材料。戦績(stat)だけは必須。他は欠けてもカードを減らして表示する
type ReportData = {
  stat: UserStatType;
  deckStat: DeckUsageStatType | null;
  opponentStat: OpponentDeckUsageStatType | null;
  streak: UserStreakType | null;
  // ここから下は年のレポートだけが引く(ほかの期間では null)
  // 月ごとの戦績(対戦のあった月だけ)
  monthlyHistory: UserStatMonthlyType[] | null;
  // 思い出の大会・入賞のまとめ・デッキのレシピ
  yearExtras: YearReportExtrasType | null;
  // 最長の連勝・いちばん対戦した日
  highlights: UserStatHighlightsType | null;
};

// 欠けてもカードを減らして出せる材料の取得。通信の失敗も「取れなかった」に丸める
// (Promise.all に素の fetch を並べると、1本の失敗でレポート全体が失敗になる)
async function fetchOptionalJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function fetchReportData(userId: string, period: RecapPeriod): Promise<ReportData> {
  // ふりかえりの数字は全て不戦勝・不戦敗を外して集計する。1枚ずつカードにして見せる面なので、
  // カードごとに条件が違うと同じ期間の勝率が2種類出てしまう(utils/excludeDefaultMatches)。
  // 全体戦績のカードには、公式のスイスドロー成績と違う数字だと分かるよう断りを出している。
  const query = `${periodQuery(period)}&${EXCLUDE_DEFAULT_MATCHES_QUERY}`;
  const year = period.kind === "year" ? period.year : null;
  const [statRes, deckRes, opponentRes, streakRes, history, yearExtras, highlights] = await Promise.all([
    fetch(`/api/users/${userId}/stat?${query}`, { cache: "no-store" }),
    // デッキは1デッキ1行で数える(相棒=スプライトの違いでは分けない)。レポート通知の
    // 「相棒デッキは『◯◯』でした」(core-apiserver の topDeckName)がデッキ単位の1位を出すので、
    // ここで分けると、同じデッキを相棒違いで使った期間に、通知とこの画面の1位が別のデッキになる。
    // 行に出るアイコンは、その期間にいちばん多く使った組み合わせ。
    fetch(`/api/users/${userId}/deck-usage?${query}`, { cache: "no-store" }),
    fetch(`/api/users/${userId}/opponent-deck-usage?${query}`, {
      cache: "no-store",
    }),
    fetch(`/api/users/${userId}/streak`, { cache: "no-store" }),
    // 年のレポートだけ: 月ごとの戦績と、思い出の大会・デッキのレシピ
    year
      ? fetchOptionalJson<UserStatHistoryType>(
          `/api/users/${userId}/stat/history?period=year&year=${year}&${EXCLUDE_DEFAULT_MATCHES_QUERY}`,
        )
      : null,
    year
      ? fetchOptionalJson<YearReportExtrasType>(`/api/users/${userId}/report/year?year=${year}`)
      : null,
    // 上流が古いと 404 が返る(そのときは最長の連勝のカードを出さない)
    year
      ? fetchOptionalJson<UserStatHighlightsType>(
          `/api/users/${userId}/stat/highlights?year=${year}&${EXCLUDE_DEFAULT_MATCHES_QUERY}`,
        )
      : null,
  ]);

  if (!statRes.ok) throw new Error("failed to fetch user stat");

  const stat: UserStatType = await statRes.json();

  /*
   * 年で絞れたかを応答で確かめる。上流が古い(year を知らない)と、期間の指定なしとして
   * 当月の数字が 200 で返る。それを「2026年の戦績」として出すと、月の数字が年の数字に見える。
   * 新しい上流は絞った年を応答に載せるので、載っていなければ取得失敗として扱う。
   */
  if (year && stat.year !== year) {
    throw new Error("upstream does not support the year filter");
  }

  return {
    stat,
    deckStat: deckRes.ok ? await deckRes.json() : null,
    opponentStat: opponentRes.ok ? await opponentRes.json() : null,
    streak: streakRes.ok ? await streakRes.json() : null,
    // 月ごとの戦績も、年で引けた応答だけを使う(理由は上と同じ)
    monthlyHistory: year && history?.year === year ? (history.history ?? []) : null,
    yearExtras: year && yearExtras?.year === year ? yearExtras : null,
    highlights: year && highlights?.year === year ? highlights : null,
  };
}

/*
 * ふりかえり（/users/report/weeks/[week]、/users/report/[yearMonth]、
 * /users/report/years/[year]、/users/report/environments/[id]）。
 *
 * その期間の記録から「1枚1メッセージ」のカードを組み立て、縦に流して読ませる。
 * カードは画面に入ったところで下からふわりと現れ、1枚ずつ画像としてシェアできる。
 *
 * 期間の選択はここではなく入口の一覧(/users/report)が持つ。この画面は
 * 「選ばれた1つの期間」を見せることに徹する。
 *
 * 期間が変わったときはページ側が key で作り直すため、
 * 表示状態や取得済みの環境データはここで初期化しない。
 */
export default function TemplateUserReport({ userId, period }: Props) {
  const [env, setEnv] = useState<PeriodDeckEnv | null>(null);
  // シェア対象のカード。閉じるアニメーションの間も中身を保つため、
  // 開閉フラグ(shareOpen)とは別に持つ。
  const [shareTarget, setShareTarget] = useState<RecapCard | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  // ページをまとめてシェアするモーダル(載せるページは shareAllCards)
  const [shareAllOpen, setShareAllOpen] = useState(false);

  const shouldReduceMotion = useReducedMotion();

  // その期間の戦績・デッキ・相手・ストリーク。期間が変わると取り直し、失敗時は retry(load)で取り直す
  const {
    data: report,
    loading: isLoading,
    error: hasError,
    retry: load,
  } = useSeededResource(`${userId}:${periodValue(period)}`, () =>
    fetchReportData(userId, period),
  );
  const stat = report?.stat ?? null;
  const deckStat = report?.deckStat ?? null;
  const opponentStat = report?.opponentStat ?? null;
  const streak = report?.streak ?? null;
  const monthlyHistory = report?.monthlyHistory ?? null;
  const yearExtras = report?.yearExtras ?? null;
  const highlights = report?.highlights ?? null;

  // その期間に多く使ったデッキ / 多く当たった相手を上位3件まで。
  // API は件数降順で返すが、表示の根拠を並び順に依存させないため明示的に並べ替える。
  const topDecks = useMemo(
    () => [...(deckStat?.decks ?? [])].sort((a, b) => b.count - a.count).slice(0, 3),
    [deckStat],
  );
  const topOpponents = useMemo(
    () => [...(opponentStat?.decks ?? [])].sort((a, b) => b.count - a.count).slice(0, 3),
    [opponentStat],
  );

  // 環境との突き合わせやポスト文は主役(1位)を対象にする
  const topDeck = topDecks[0] ?? null;
  const topOpponent = topOpponents[0] ?? null;

  // 相手のデッキが決まってから、その期間の環境データを引く（相手がいない期間は引かない）。
  // 年のレポートでは引かない。環境の集計は週ごとで、1年ぶん(約52週)を引くと往復が増えすぎるうえ、
  // 新しい16週だけで比べると「1年で当たった割合」と「直近4か月の環境」を並べることになる
  useEffect(() => {
    if (!topOpponent || period.kind === "year") return;

    let cancelled = false;
    fetchPeriodDeckEnv(period).then((result) => {
      if (!cancelled) setEnv(result);
    });
    return () => {
      cancelled = true;
    };
  }, [topOpponent, period]);

  const envRate = useMemo(() => {
    if (!env || !topOpponent) return null;
    return envUsageRate(
      env,
      (topOpponent.pokemon_sprites ?? []).map((s) => s.id),
    );
  }, [env, topOpponent]);

  // 大会スタンプ(参加した大会を種類ごとに並べる)。出す期間と条件は eventStampsForReport
  const eventStamps = useMemo(
    () => (stat ? eventStampsForReport(stat, period) : null),
    [stat, period],
  );

  // 年のレポートだけ: 月ごとの対戦数(12か月ぶんに広げたもの)
  const monthly = useMemo(
    () =>
      period.kind === "year" && monthlyHistory
        ? buildYearMonthly(period.year, monthlyHistory)
        : null,
    [period, monthlyHistory],
  );

  // 年のレポートだけ: 思い出の大会
  const memorableEvents = useMemo(
    () => (period.kind === "year" ? (yearExtras?.events ?? []) : []),
    [period, yearExtras],
  );

  // 年のレポートだけ: いちばん勝てた相手・いちばん苦戦した相手
  const matchups = useMemo(
    () => (period.kind === "year" ? pickYearMatchups(opponentStat?.decks ?? []) : null),
    [period, opponentStat],
  );

  // 年のレポートだけ: 最長の連勝(といちばん対戦した日)
  const winStreak = useMemo(
    () => (period.kind === "year" ? yearWinStreak(highlights) : null),
    [period, highlights],
  );

  // 年のレポートだけ: 入賞のまとめ
  const trophies = period.kind === "year" ? (yearExtras?.trophies ?? null) : null;

  // 連続記録のカードを出すかと、いまの週数・最長の週数のどちらを主役にするか
  const streakVariant = recapStreakVariant(period, streak);

  // 年のレポートだけ: 多く使ったデッキのレシピ。相棒デッキのページと同じ順位で、
  // デッキコードが引けたものだけ(コードを登録していないデッキは出さない)
  const deckLists = useMemo<RecapDeckListItem[]>(() => {
    if (period.kind !== "year" || !yearExtras) return [];

    return topDecks.flatMap((deck, index) => {
      const kind = RECAP_DECK_LIST_KINDS[index];
      const code = yearExtras.deck_lists.find((item) => item.deck_id === deck.deck_id)?.code;
      return kind && deck.deck_id && code ? [{ kind, rank: index + 1, deck, code }] : [];
    });
  }, [period, yearExtras, topDecks]);

  // その期間に使ったデッキの数(年のレポートの1枚目に添える)
  const usedDeckCount = useMemo(
    () => (deckStat?.decks ?? []).filter((deck) => deck.deck_id && deck.count > 0).length,
    [deckStat],
  );

  // usage_rate の分母は相手のデッキ集計側で数えた試合数。戦績(stat)側の試合数とは
  // 集計条件が異なりうるため、「N戦中M回」はこちらを分母にして率と食い違わせない。
  const opponentTotalMatches = opponentStat?.total_matches || stat?.total_matches || 0;

  const cards = useMemo<RecapCard[]>(() => {
    if (!stat || stat.total_matches === 0) return [];

    const list: RecapCard[] = [
      {
        kind: "summary",
        node: <RecapSummaryCard period={period} stat={stat} deckCount={usedDeckCount} />,
      },
    ];

    // 年のレポートだけ: 12か月の対戦数。まとめのすぐ後に置き、1年の流れを先に見せる
    // (対戦した月の少ない年には出さない。shouldShowMonthlyCard)
    if (monthly && shouldShowMonthlyCard(monthly)) {
      list.push({
        kind: "months",
        node: <RecapMonthlyCard period={period} monthly={monthly} />,
      });
    }

    if (topDecks.length > 0) {
      list.push({
        kind: "deck",
        node: (
          <RecapDeckCard
            period={period}
            decks={topDecks}
            totalMatches={stat.total_matches}
          />
        ),
      });
    }

    // 年のレポートだけ: 多く使ったデッキのレシピ(相棒デッキのページの続き)
    for (const item of deckLists) {
      list.push({
        kind: item.kind,
        node: (
          <RecapDeckListCard period={period} rank={item.rank} deck={item.deck} code={item.code} />
        ),
      });
    }

    if (topOpponents.length > 0) {
      list.push({
        kind: "opponent",
        node: (
          <RecapOpponentCard
            period={period}
            opponents={topOpponents}
            totalMatches={opponentTotalMatches}
            envRate={envRate}
            envTotalVotes={env?.totalVotes ?? null}
          />
        ),
      });
    }

    // 年のレポートだけ: 相性。いちばん向き合った相手(回数の話)に続けて、勝敗の話を置く
    if (matchups) {
      list.push({
        kind: "matchup",
        node: <RecapMatchupCard period={period} matchups={matchups} />,
      });
    }

    // 年のレポートだけ: 最長の連勝。デッキと相手の話が終わったところで、結果の話へ移る
    if (winStreak) {
      list.push({
        kind: "winstreak",
        node: <RecapWinStreakCard period={period} winStreak={winStreak} />,
      });
    }

    // 年のレポートだけ: 思い出の大会。大会スタンプ(どの舞台に何回立ったか)の前に置く
    if (memorableEvents.length > 0) {
      list.push({
        kind: "memories",
        node: <RecapMemorableEventsCard period={period} events={memorableEvents} />,
      });
    }

    // 年のレポートだけ: 入賞のまとめ(思い出の大会の続き)
    if (trophies) {
      list.push({
        kind: "trophies",
        node: <RecapTrophyCard period={period} trophies={trophies} />,
      });
    }

    if (eventStamps) {
      list.push({
        kind: "events",
        node: <RecapEventStampCard period={period} rows={eventStamps} />,
      });
    }

    // 連続記録。出す期間と、いまの週数・最長の週数のどちらを主役にするかは recapStreakVariant
    if (streak && streakVariant) {
      list.push({
        kind: "streak",
        node: <RecapStreakCard period={period} streak={streak} variant={streakVariant} />,
      });
    }

    list.push({
      kind: "outro",
      node: <RecapOutroCard period={period} totalMatches={stat.total_matches} />,
    });

    return list;
  }, [
    stat,
    period,
    topDecks,
    topOpponents,
    opponentTotalMatches,
    envRate,
    env,
    eventStamps,
    streak,
    streakVariant,
    usedDeckCount,
    monthly,
    deckLists,
    memorableEvents,
    matchups,
    winStreak,
    trophies,
  ]);

  // まとめてシェアに載せるページ。年のレポートは締めのほかの全部、ほかは4枚に絞る(選び方は pickShareAllImageKinds)
  const shareAllCards = useMemo(() => {
    const kinds = pickShareAllImageKinds(
      cards.map((card) => card.kind),
      period,
    );
    return cards.filter((card) => kinds.includes(card.kind));
  }, [cards, period]);
  const shareAllKinds = shareAllCards.map((card) => card.kind);

  const postContext: RecapPostContext | null = stat
    ? {
        period,
        stat,
        deck: topDeck ?? undefined,
        opponent: topOpponent ?? undefined,
        opponentTotalMatches,
        envRate,
        streak: streak ?? undefined,
        streakVariant: streakVariant ?? undefined,
        eventStamps: eventStamps ?? undefined,
        monthly: monthly ?? undefined,
        memorableEvents,
        deckLists,
        matchups: matchups ?? undefined,
        winStreak: winStreak ?? undefined,
        trophies: trophies ?? undefined,
      }
    : null;

  return (
    // 上の余白(pt-3)は先頭の戻るバーが持つ
    <div className="mx-auto flex w-full max-w-md flex-col gap-3 pb-6">
      {/* 期間はここでは切り替えない。入口の一覧へ戻す導線と、いま見ている期間の名前だけ置く。
          期間名までを1つのリンクにして、矢印だけでなく名前をタップしても戻れるようにする。
          カードが縦に長く続くので、スクロールしてもヘッダーの下に残す。 */}
      <FixedBackLinkBar
        href="/users/report"
        label={periodTitle(period)}
        ariaLabel="バトルレポートの一覧へ戻る"
      />

      {hasError ? (
        <Card className="shadow-md">
          <CardBody className="py-10">
            <FetchError message="バトルレポートを取得できませんでした" onRetry={load} />
          </CardBody>
        </Card>
      ) : isLoading ? (
        <div className="flex flex-col items-center justify-center gap-2 py-24">
          <Spinner size="sm" />
          <span className="text-[0.6875rem] text-default-400">
            バトルレポートを作っています
          </span>
        </div>
      ) : cards.length === 0 ? (
        <EmptyPeriod period={period} />
      ) : (
        <div className="flex flex-col gap-8">
          {cards.map((card) => (
            <RecapSection
              key={card.kind}
              reduceMotion={shouldReduceMotion === true}
              onShare={() => {
                setShareTarget(card);
                setShareOpen(true);
              }}
            >
              {card.node}
            </RecapSection>
          ))}
        </div>
      )}

      {/* 1枚ずつのシェアとは別に、ページをまとめて渡す(年のレポートは締めのほかの全部、ほかは4枚まで)。
          主役はレポートそのものなので、幅いっぱいの面を張らず、
          読み終わりに置いた控えめなボタンにしている。 */}
      {!hasError && !isLoading && shareAllCards.length > 1 && (
        <div className="flex justify-center pt-1">
          <Button
            size="md"
            radius="full"
            variant="bordered"
            className="h-11 border-default-200 px-6 text-sm font-bold text-default-600"
            startContent={<LuImages className="h-4 w-4" />}
            onPress={() => setShareAllOpen(true)}
          >
            {shareAllCards.length}枚まとめてシェア
          </Button>
        </div>
      )}

      {postContext && shareAllCards.length > 0 && (
        <PanelShareModal
          isOpen={shareAllOpen}
          onOpenChange={() => setShareAllOpen((open) => !open)}
          onClose={() => setShareAllOpen(false)}
          description={buildShareAllDescription(
            cards.map((card) => card.kind),
            shareAllKinds,
          )}
          postText={buildRecapAllPostText(postContext, pickShareAllKinds(shareAllKinds))}
          filenamePrefix={`recap_${periodValue(period).replace(":", "_")}_all`}
          capture={{
            width: CARD_WIDTH,
            bare: true,
            desiredPixelRatio: SHARE_PIXEL_RATIO,
          }}
          sheets={shareAllCards.map((card) => ({ key: card.kind, node: card.node }))}
        />
      )}

      {postContext && shareTarget && (
        <PanelShareModal
          isOpen={shareOpen}
          onOpenChange={() => setShareOpen((open) => !open)}
          onClose={() => setShareOpen(false)}
          description="表示中の内容を画像にして、ポスト文と一緒にシェアできます。"
          postText={buildRecapPostText(shareTarget.kind, postContext)}
          filenamePrefix={`recap_${periodValue(period).replace(":", "_")}_${shareTarget.kind}`}
          // カードは実寸で組んであるので、端末幅に合わせず縦横比のまま書き出す
          capture={{
            width: CARD_WIDTH,
            bare: true,
            desiredPixelRatio: SHARE_PIXEL_RATIO,
          }}
        >
          {() => shareTarget.node}
        </PanelShareModal>
      )}
    </div>
  );
}

/*
 * カード1枚ぶんのセクション。
 *
 * 画面に入ったところで下からふわりと現れる。once を立てているので一度出たら
 * それきりで、上下に往復しても再生し直さない（点滅して見えるのを避ける）。
 * シェアはカードごとに紐づける。縦に流す構成では「いま見ているカード」が
 * 一意に決まらないため、ボタンをそのカードの上に置いて対象を示す。
 */
function RecapSection({
  reduceMotion,
  onShare,
  children,
}: {
  reduceMotion: boolean;
  onShare: () => void;
  children: ReactNode;
}) {
  return (
    <motion.section
      // モーション低減を選んでいる端末では動かさず、最初から見えている状態にする
      initial={reduceMotion ? false : { opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
    >
      {/* pb-4 は、下辺からはみ出すボタンのぶんの逃げ */}
      <div className="relative pb-4">
        <RecapCardPreview>{children}</RecapCardPreview>

        {/* カードの下辺に半分かける形で浮かせる。カードの中に置くと、右下に数字が来る
            面(サマリーの勝率・相棒デッキの先攻勝率)で中身を隠してしまうため。
            どの面の色の上でも見えるよう白で置く。 */}
        <Button
          isIconOnly
          radius="full"
          aria-label="画像にしてシェアする"
          /*
           * 色はテーマに追従させない。レポートの面は固定色なので、その上に置くボタンも
           * 固定でないと釣り合わない（text-default-700 はダークで明るい灰になり、
           * 白い地の上でほとんど見えなくなる）。
           */
          style={{ backgroundColor: "#ffffff", color: "#3f3f46" }}
          // 締めのページは面が白いので、縁が無いとボタンが地に溶ける
          className="absolute bottom-0 right-4 h-11 w-11 min-w-11 shadow-lg ring-1 ring-black/10"
          onPress={onShare}
        >
          <LuShare2 className="h-4.5 w-4.5" />
        </Button>
      </div>
    </motion.section>
  );
}

// その期間に1戦も記録が無いとき。カードは作れないので、記録への導線だけ置く。
//
// 期間がもう終わっているなら(環境の切り替わり後に、終わった環境のレポートへ来た人など)、
// その期間に記録を足しても意味が薄いので、いまの対戦を記録する方へ案内する
// (D4_WINBACK_PLAN.md §2.4。呼び戻しの投稿のリンクは、その環境に記録の無い人も踏む)。
function EmptyPeriod({ period }: { period: RecapPeriod }) {
  const ended = isPeriodEnded(period, todayJSTDateString());

  return (
    <Card className="shadow-md">
      <CardBody className="flex flex-col gap-4 p-6">
        <div className="flex flex-col gap-1">
          <span className="text-sm font-black text-foreground">
            {periodTitle(period)}の対戦はまだありません
          </span>
          <span className="text-[0.6875rem] leading-relaxed text-default-500">
            {ended
              ? "この期間はもう終わっています。いまの対戦を1戦記録すると、新しい期間のレポートが作られます。"
              : "勝敗と相手のデッキだけなら10秒で残せます。1戦記録すると、この期間のレポートが作られます。"}
          </span>
        </div>

        {ended ? (
          <LinkButton href="/records/create" color="primary" className="w-full">
            いまの対戦を記録する
          </LinkButton>
        ) : (
          <LinkButton href="/records/quick" color="primary" className="w-full">
            10秒で1戦を記録する
          </LinkButton>
        )}
      </CardBody>
    </Card>
  );
}
