"use client";

import { useEffect, useMemo, useState } from "react";

import { Card, CardBody, Tab, Tabs } from "@heroui/react";

import PanelShareModal from "@app/components/organisms/Share/PanelShareModal";
import PanelShareButton from "@app/components/organisms/Share/PanelShareButton";
import DeckDistributionShareCard, {
  type ShareDeckRow,
} from "@app/components/organisms/DeckUsage/DeckDistributionShareCard";
import { buildDeckDistributionPostText } from "@app/utils/panelPostText";

import { EnvironmentType } from "@app/types/environment";
import { StandardRegulationType } from "@app/types/standard_regulation";
import { DEFAULT_REGULATION_ID, regulationDisplay } from "@app/types/regulation";
import RegulationSegmentedControl from "@app/components/molecules/RegulationSegmentedControl";
import { ChampionshipSeriesType } from "@app/types/championship_series";
import { OpponentDeckUsageStatType } from "@app/types/opponent_deck_usage_stat";
import {
  seasonOptionsFromChampionshipSeries,
  currentSeasonValue,
} from "@app/utils/season";
import {
  getCurrentYearMonth,
  generateYearMonthOptions,
} from "@app/utils/yearMonthOptions";
import OpponentDeckDistributionChart, {
  buildOpponentDeckDisplay,
} from "@app/components/organisms/DeckUsage/OpponentDeckDistributionChart";
import { CHART_BOX_NORMAL } from "@app/components/organisms/DeckUsage/pieChartLayout";
import FetchError from "@app/components/molecules/FetchError";
import useOldestRecordEventDate from "@app/hooks/useOldestRecordEventDate";
import TabbedDeckPicker from "@app/components/molecules/TabbedDeckPicker";
import { useSelectableDecks } from "@app/hooks/useSelectableDecks";
import { getDeckSpriteBySlot } from "@app/utils/deckSprite";
import { EXCLUDE_DEFAULT_MATCHES_QUERY } from "@app/utils/excludeDefaultMatches";
import { useStatsRevision } from "@app/utils/statsClient";

type FilterMode = "month" | "environment" | "season" | "regulation";

type Props = {
  userId: string;
  environments: EnvironmentType[];
  currentEnvironmentId?: string;
  standardRegulations: StandardRegulationType[];
  championshipSeries: ChampionshipSeriesType[];
  userCreatedAt?: string;
  // セクション見出し。パネル自身が見出し行を描画し、その右端にシェアボタンを置く。
  sectionTitle: string;
};

export default function OpponentDeckUsagePanel({
  userId,
  environments,
  currentEnvironmentId,
  standardRegulations,
  championshipSeries,
  userCreatedAt,
  sectionTitle,
}: Props) {
  const [filterMode, setFilterMode] = useState<FilterMode>("environment");
  const [yearMonth, setYearMonth] = useState<string>(getCurrentYearMonth);
  const [environmentId, setEnvironmentId] = useState<string>(
    currentEnvironmentId ?? environments[0]?.id ?? "",
  );
  const [season, setSeason] = useState<string>(() =>
    currentSeasonValue(championshipSeries),
  );
  const [standardRegulationId, setStandardRegulationId] = useState<string>(
    standardRegulations[0]?.id ?? "",
  );

  // レギュレーション区分(スタンダード/エクストラ/殿堂/その他)。期間の絞り込みとは直交する軸で、
  // 既定はスタンダード(レギュレーションが混ざった数字を初期表示しない)。
  const [regulationId, setRegulationId] = useState<number>(DEFAULT_REGULATION_ID);
  const [stat, setStat] = useState<OpponentDeckUsageStatType | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [ownDeckId, setOwnDeckId] = useState<string>("");
  /*
   * 「自分のデッキ」セレクタの候補は、本人のデッキすべて(利用中・アーカイブ済み。記録の無いデッキも含む)を
   * 利用中/アーカイブ済みのタブで分けて出す(記録一覧の絞り込みと同じ。hooks/useSelectableDecks)。
   * 期間には左右されないので、期間を変えても選んでいるデッキはそのまま。その期間に対戦が無ければ空になる
   */
  const {
    decks: ownDecks,
    isLoading: isOwnDecksLoading,
    isError: isOwnDecksError,
    retry: retryOwnDecks,
  } = useSelectableDecks(true);
  // 取得に失敗したか。失敗時は集計を捨ててエラー表示に切り替える
  // (前の期間の数字が新しい期間ラベルのまま残ると、別の期間の集計として読めてしまう)
  const [isError, setIsError] = useState(false);
  // 「再読み込み」で取り直すためのキー。増やすと取得のeffectが走り直す
  const [reloadKey, setReloadKey] = useState(0);
  // 集計に入る記録が変わったら取り直す(この画面の上に開いた記録情報モーダルでの変更。utils/statsClient)
  const statsRevision = useStatsRevision();
  // シェアモーダルの開閉
  const [shareOpen, setShareOpen] = useState(false);

  // 「月次」の選択肢は、実際に記録されている最も古い対戦のevent_dateを起点にする。
  // 取得前・取得失敗時はユーザー登録日、それも無ければ直近12ヶ月にフォールバックする
  // (デッキ使用率分析パネルと同じ値を使うので、取得はフックの中で共有される)。
  const oldestEventDate = useOldestRecordEventDate(userId);
  const yearMonthOptions = generateYearMonthOptions(
    oldestEventDate ?? userCreatedAt ?? undefined,
  );
  const seasonOptions = seasonOptionsFromChampionshipSeries(championshipSeries);

  useEffect(() => {
    let cancelled = false;

    async function fetchStat() {
      setIsLoading(true);
      try {
        // 勝率・対戦数は不戦勝・不戦敗を外して集計する(utils/excludeDefaultMatches)
        const params = new URLSearchParams(EXCLUDE_DEFAULT_MATCHES_QUERY);
        params.set("regulation_id", String(regulationId));
        if (filterMode === "month" && yearMonth) {
          params.set("year_month", yearMonth);
        } else if (filterMode === "environment" && environmentId) {
          params.set("environment_id", environmentId);
        } else if (filterMode === "season" && season) {
          params.set("season", season);
        } else if (filterMode === "regulation" && standardRegulationId) {
          params.set("standard_regulation_id", standardRegulationId);
        }
        if (ownDeckId) params.set("deck_id", ownDeckId);

        const res = await fetch(
          `/api/users/${userId}/opponent-deck-usage?${params.toString()}`,
          {
            cache: "no-store",
          },
        );

        if (!res.ok) {
          if (!cancelled) {
            setStat(null);
            setIsError(true);
          }
          return;
        }

        const data: OpponentDeckUsageStatType = await res.json();
        if (!cancelled) {
          setStat(data);
          setIsError(false);
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) {
          setStat(null);
          setIsError(true);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    fetchStat();
    return () => {
      cancelled = true;
    };
  }, [
    userId,
    filterMode,
    yearMonth,
    environmentId,
    season,
    standardRegulationId,
    regulationId,
    ownDeckId,
    reloadKey,
    statsRevision,
  ]);

  const decks = useMemo(() => stat?.decks ?? [], [stat]);
  // 使用デッキを絞り込んでいるときは、どのデッキを選んでいるかシェア画像でもスプライトで示す。
  // 円グラフのバッジ(OpponentDeckDistributionChart の deckSpriteUrls)と同じ扱いにし、
  // 1体でも登録があれば position でスロットを固定して2枠表示、1体も無いデッキでは
  // 何も出さない(モンスターボール2つはデッキの手掛かりにならないため)。
  const selectedOwnDeck = ownDeckId ? ownDecks.find((d) => d.id === ownDeckId) : undefined;
  // 出すのはいまのデッキのスプライト(デッキ一覧と同じもの)。期間を変えても入れ替わらない
  const ownDeckSprites = selectedOwnDeck?.sprites ?? [];
  const ownDeckSprite1 = getDeckSpriteBySlot(ownDeckSprites, 1);
  const ownDeckSprite2 = getDeckSpriteBySlot(ownDeckSprites, 2);
  const hasOwnDeckSprite = Boolean(ownDeckSprite1 || ownDeckSprite2);

  // 「環境」と「レギュレーションマーク」はスタンダードのカードプールを前提にした区切りのため、
  // エクストラ・殿堂では月次とシーズンだけを出す。
  const isStandardRegulation = regulationId === DEFAULT_REGULATION_ID;

  const filterTabs: { key: FilterMode; title: string }[] = [
    { key: "month", title: "月次" },
    ...(isStandardRegulation
      ? [{ key: "environment" as FilterMode, title: "環境" }]
      : []),
    { key: "season", title: "シーズン" },
    ...(isStandardRegulation
      ? [{ key: "regulation" as FilterMode, title: "レギュレーションマーク" }]
      : []),
  ];

  // レギュレーションを切り替えると選べる集計タブも変わるため、集計の選択もそれに合わせる。
  //  ・スタンダードへ戻したとき: 既定の集計である環境へ戻す。
  //  ・エクストラ・殿堂へ切り替えたとき: 消えるタブ(環境・レギュレーションマーク)を選んだ
  //    ままだと、その条件で集計され続けてしまうためシーズンへ寄せる
  //    (エクストラ・殿堂でも母数を確保しやすい区切り)。
  const handleRegulationChange = (nextRegulationId: number) => {
    setRegulationId(nextRegulationId);

    if (nextRegulationId === DEFAULT_REGULATION_ID) {
      setFilterMode("environment");
      return;
    }

    if (filterMode === "environment" || filterMode === "regulation") {
      setFilterMode("season");
    }
  };

  const periodFilterLabel =
    filterMode === "month"
      ? (yearMonthOptions.find((o) => o.value === yearMonth)?.label ?? yearMonth)
      : filterMode === "environment"
        ? `『${environments.find((e) => e.id === environmentId)?.title ?? ""}』環境`
        : filterMode === "season"
          ? (seasonOptions.find((o) => o.value === season)?.label ?? season)
          : `『${standardRegulations.find((r) => r.id === standardRegulationId)?.marks ?? ""}』`;

  // レギュレーションはパネル上のセグメントで選ぶが、シェア画像には写らない。
  // 既定のスタンダード以外を見ているときは、何のレギュレーションの数字か分かるよう添える。
  const filterLabel =
    regulationId === DEFAULT_REGULATION_ID
      ? periodFilterLabel
      : `${periodFilterLabel}(${regulationDisplay(regulationId).name})`;

  // ポスト文に、どのデッキ使用時の分布かを独立した行で添える。絞り込んでいないときも
  // 「すべての使用デッキでの」と書き、デッキで絞っていないことを明示する。
  const ownDeckLine = selectedOwnDeck
    ? `『${selectedOwnDeck.name}』使用時の`
    : "すべての使用デッキでの";
  /*
   * ポスト文の見出し。
   *
   * 集計条件の但し書き(「不戦勝・不戦敗を除く」)は入れない。この分析は相手のデッキが
   * 記録されている対戦だけを対象にしており、相手のいない不戦勝・不戦敗はそもそも
   * 母数に入らない。断ると「入りうるものを外している」と読めて、かえって誤解を招く。
   */
  const postHeading = `${filterLabel}\n${ownDeckLine}\n対戦相手のデッキ分析`;
  // シェア画像の見出しに添える使用デッキ。「月毎の勝率推移」のシェア画像と同じく、
  // デッキを選んでいればスプライトとデッキ名、選んでいなければ「すべての使用デッキ」になる。
  // スプライトは画面のセレクタに添えているもの(いまのデッキのスプライト)と同じにする。
  const shareDeck = selectedOwnDeck
    ? {
        name: selectedOwnDeck.name,
        spriteIds: [ownDeckSprite1?.id, ownDeckSprite2?.id] as [
          string | undefined,
          string | undefined,
        ],
        hasSprite: hasOwnDeckSprite,
      }
    : null;

  // シェア画像・ポスト文に渡す表示データ。
  // 「その他」への集約と配色は画面の円グラフと同じ関数で求め、並び・色をずらさない。
  const shareRows = useMemo(() => {
    const { items, colors, softColors } = buildOpponentDeckDisplay(decks);
    const rows = items.map((deck, idx): ShareDeckRow => {
      const sprite1 = getDeckSpriteBySlot(deck.pokemon_sprites, 1);
      const sprite2 = getDeckSpriteBySlot(deck.pokemon_sprites, 2);
      return {
        key: `${deck.deck_info}-${idx}`,
        name: deck.deck_info,
        spriteIds: [sprite1?.id, sprite2?.id],
        hasSprite: Boolean(sprite1 || sprite2),
        count: deck.count,
        usageRate: deck.usage_rate,
        winRate: deck.win_rate,
      };
    });
    return { rows, colors, softColors };
  }, [decks]);

  return (
    <>
      {/* セクション見出し行。タイトルを左、シェアボタンを右端に置く（ダッシュボードの
          「対戦環境データ」の見出し行と同じ配置ルール）。集計が空の間は画像に載せる
          中身が無いためシェアを押させない。 */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-default-700">{sectionTitle}</h2>
        <PanelShareButton
          isDisabled={isLoading || decks.length === 0}
          onPress={() => setShareOpen(true)}
        />
      </div>
      {/* 広い画面ではデッキの候補をパネルの下へ重ねて出すので、切り抜かない(TabbedDeckPicker) */}
      <Card className="lg:overflow-visible">
        <CardBody className="gap-4 p-4 lg:overflow-visible">
          {/* レギュレーション区分の絞り込み(期間の絞り込みとは独立に効く) */}
          <RegulationSegmentedControl
            regulationId={regulationId}
            onChange={handleRegulationChange}
          />

          {/* フィルタータブ */}
          {/* 親のダッシュボード側がlg:columns-2のCSS多段組みレイアウトを使っており、
              position: stickyは多段組みコンテナ内で正しく機能しない(見た目の位置と
              クリック判定がズレてタップに反応しなくなる)ため、ここではstickyにしない */}
          <Tabs
            fullWidth
            size="sm"
            selectedKey={filterMode}
            onSelectionChange={(key) => setFilterMode(key as FilterMode)}
            classNames={{
              tab: "h-7",
              tabContent: "font-bold text-xs",
            }}
          >
            {filterTabs.map((tab) => (
              <Tab key={tab.key} title={tab.title} />
            ))}
          </Tabs>

          {/* セレクタ */}
          <div className="relative">
            <select
              name="opponent-deck-usage-period"
              value={
                filterMode === "month"
                  ? yearMonth
                  : filterMode === "environment"
                    ? environmentId
                    : filterMode === "season"
                      ? season
                      : standardRegulationId
              }
              onChange={(e) => {
                if (filterMode === "month") {
                  setYearMonth(e.target.value);
                } else if (filterMode === "environment") {
                  setEnvironmentId(e.target.value);
                } else if (filterMode === "season") {
                  setSeason(e.target.value);
                } else {
                  setStandardRegulationId(e.target.value);
                }
              }}
              className="w-full appearance-none rounded-xl border border-default-200 bg-default-100 px-4 py-2.5 pr-10 text-sm font-bold text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              {filterMode === "month"
                ? yearMonthOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))
                : filterMode === "environment"
                  ? environments.map((env) => (
                      <option key={env.id} value={env.id}>
                        『{env.title}』
                      </option>
                    ))
                  : filterMode === "season"
                    ? seasonOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))
                    : standardRegulations.map((reg) => (
                        <option key={reg.id} value={reg.id}>
                          『{reg.marks}』
                        </option>
                      ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-default-400 text-xs">
              ▼
            </span>
          </div>

          {/* 自分のデッキセレクタ(対面相性の勝率は使用デッキによって変わるため)。月毎の勝率推移パネルと同じ。
              利用中/アーカイブ済みのタブで分けた候補から選び、候補と欄にスプライトを出す */}
          <TabbedDeckPicker
            value={ownDeckId}
            onChange={setOwnDeckId}
            decks={ownDecks}
            isLoading={isOwnDecksLoading}
            isError={isOwnDecksError}
            onRetry={retryOwnDecks}
            allLabel="使用したすべてのデッキで集計"
          />

          {/* 期間ラベル */}
          <p className="text-center text-xs text-default-400 -mt-2">
            {filterLabel}
            <br />
            {ownDeckLine}
            <br />
            対戦相手のデッキ分析
          </p>

          {/* グラフ + 凡例 */}
          {isError ? (
            // 読み込み中・空状態・グラフと同じ高さの枠に収める(差し替わりで下がずれないように)
            <div
              className="flex items-center justify-center"
              style={{ height: CHART_BOX_NORMAL.height }}
            >
              <FetchError
                message="対戦相手のデッキ分析を取得できませんでした"
                onRetry={() => setReloadKey((key) => key + 1)}
                isRetrying={isLoading}
                compact
              />
            </div>
          ) : (
            <OpponentDeckDistributionChart
              decks={decks}
              isLoading={isLoading}
              hasData={stat !== null}
              emptyMessage={
                "この期間の対戦記録がまだありません。\n記録を作成すると対戦相手のデッキ分析が表示されます。"
              }
            />
          )}
        </CardBody>
      </Card>

      <PanelShareModal
        isOpen={shareOpen}
        onOpenChange={() => setShareOpen((open) => !open)}
        onClose={() => setShareOpen(false)}
        description="対戦相手のデッキ分析を画像にして、ポスト文と一緒にシェアできます。"
        postText={buildDeckDistributionPostText(postHeading, shareRows.rows)}
        filenamePrefix="opponent_deck_usage"
      >
        {(width) => (
          <DeckDistributionShareCard
            title="対戦相手のデッキ分析"
            subtitle={filterLabel}
            deck={shareDeck}
            rows={shareRows.rows}
            colors={shareRows.colors}
            softColors={shareRows.softColors}
            usageLabel="対面率"
            width={width}
          />
        )}
      </PanelShareModal>
    </>
  );
}
