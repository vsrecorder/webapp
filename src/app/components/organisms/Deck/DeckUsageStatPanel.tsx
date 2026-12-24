import { Chip } from "@heroui/react";
import { LuSwords } from "react-icons/lu";

import ChipSkeleton from "@app/components/atoms/ChipSkeleton";
import TextSkeleton from "@app/components/atoms/TextSkeleton";

import { DeckUsageItemType } from "@app/types/deck_usage_stat";

// 勝率に応じた色分け（DeckCard/UserStatPanel などの勝率表示と同じ閾値に合わせる）
function winRateTextColor(rate: number): string {
  if (rate >= 0.55) return "text-success";
  if (rate >= 0.45) return "text-default-500";
  if (rate >= 0.4) return "text-warning";
  return "text-danger";
}

// 小数点第1位までフォーマットした数値文字列から、ちょうど割り切れる場合の
// 末尾".0"を取り除く（例: "50.0" → "50", "33.3" はそのまま）
function trimTrailingZeroDecimal(value: string): string {
  return value.endsWith(".0") ? value.slice(0, -2) : value;
}

// 割合(0〜1)を小数点第1位までのパーセント表記にする
function formatPercent(rate: number): string {
  return `${trimTrailingZeroDecimal((rate * 100).toFixed(1))}%`;
}

// 先攻時/後攻時の勝率が、デッキ全体の勝率からどれだけ乖離しているかを
// ポイント差（引き算）で表すラベルと色を算出する。
function formatWinRateDeviation(rate: number, overallWinRate: number) {
  const diffPt = Math.round((rate - overallWinRate) * 1000) / 10;
  const absLabel = trimTrailingZeroDecimal(Math.abs(diffPt).toFixed(1));

  return {
    label: diffPt === 0 ? "±0" : diffPt > 0 ? `+${absLabel}` : `-${absLabel}`,
    colorClass:
      diffPt > 0 ? "text-success" : diffPt < 0 ? "text-danger" : "text-default-400",
  };
}

const RING_RADIUS = 26;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// 骨格のときだけ、文を棒に置き換える(文は見えない形で敷くので、大きさは変わらない)
function Text({ skeleton, children }: { skeleton: boolean; children: React.ReactNode }) {
  return skeleton ? <TextSkeleton>{children}</TextSkeleton> : children;
}

function WinRateRing({ winRate, skeleton }: { winRate: number; skeleton: boolean }) {
  if (skeleton) {
    return <div className="h-20 w-20 shrink-0 animate-pulse rounded-full bg-default-200" />;
  }

  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 64 64" className={`h-full w-full ${winRateTextColor(winRate)}`}>
        <circle
          cx="32"
          cy="32"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="7"
          className="text-default-200"
          stroke="currentColor"
        />
        <circle
          cx="32"
          cy="32"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="7"
          stroke="currentColor"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={RING_CIRCUMFERENCE * (1 - winRate)}
          transform="rotate(-90 32 32)"
        />
      </svg>
      <div
        className={`absolute inset-0 flex flex-col items-center justify-center ${winRateTextColor(winRate)}`}
      >
        <span className="text-medium font-black leading-none tabular-nums">
          {formatPercent(winRate)}
        </span>
        <span className="text-[0.5625rem] font-bold opacity-80">勝率</span>
      </div>
    </div>
  );
}

// 対戦数・勝ち・負けの1枠。数字は 0 でも出す(「負け 0」は全勝を伝える)
function CountTile({
  label,
  value,
  valueClass = "",
  skeleton,
}: {
  label: string;
  value: number;
  valueClass?: string;
  skeleton: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg bg-default-100 px-1 py-2">
      <dt className="text-[0.6875rem] font-bold leading-none text-default-500">{label}</dt>
      <dd className={`text-2xl font-black leading-none tabular-nums ${valueClass}`}>
        <Text skeleton={skeleton}>{value}</Text>
      </dd>
    </div>
  );
}

// 先攻・後攻の1枠。幅 320px の端末では、割合の件数や「全体差」が次の行へ折り返す
function TurnOrderBox({
  label,
  count,
  rate,
  winRate,
  overallWinRate,
  skeleton,
}: {
  label: string;
  count: number;
  rate: number;
  winRate: number;
  overallWinRate: number;
  skeleton: boolean;
}) {
  const hasStats = count > 0;
  const deviation =
    hasStats && winRate > 0 && winRate < 1
      ? formatWinRateDeviation(winRate, overallWinRate)
      : null;

  return (
    <div className="rounded-lg bg-default-100 px-2.5 py-2">
      <div className="text-tiny font-bold text-default-600 mb-1">{label}</div>
      <div className="grid grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-0.5 text-[0.6875rem] tabular-nums">
        <span className="text-default-400">割合</span>
        <span className="text-right text-default-600">
          <Text skeleton={skeleton}>
            {hasStats ? (
              <>
                {formatPercent(rate)}
                <span className="text-default-400">（{count}件）</span>
              </>
            ) : (
              "-"
            )}
          </Text>
        </span>
        <span className="text-default-400">勝率</span>
        <span
          className={`text-right font-bold ${hasStats ? winRateTextColor(winRate) : "text-default-500"}`}
        >
          <Text skeleton={skeleton}>
            {hasStats ? formatPercent(winRate) : "-"}
            {deviation && (
              <span className={`ml-1 text-[0.625rem] font-semibold ${deviation.colorClass}`}>
                （全体差 {deviation.label}）
              </span>
            )}
          </Text>
        </span>
      </div>
    </div>
  );
}

// 集計できる対戦が無いデッキの案内。枠の地とアイコンは骨格でもそのまま出す
function EmptyNotice({
  title,
  description,
  skeleton,
}: {
  title: string;
  description: string;
  skeleton: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg bg-default-100 px-3 py-4 text-center">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
        <LuSwords className="text-base text-primary" />
      </div>
      <div className="text-tiny font-bold text-default-600">
        <Text skeleton={skeleton}>{title}</Text>
      </div>
      <div className="text-[0.625rem] text-default-400">
        <Text skeleton={skeleton}>{description}</Text>
      </div>
    </div>
  );
}

type Props = {
  // このデッキの全期間の戦績。対戦記録の無いデッキは null
  stat: DeckUsageItemType | null;
  /*
   * 骨格として描く。数字や文を見えない形で敷き、棒を重ねる。戦績によって出る行も折り返しの
   * 行数も変わるので、実体と同じ部品で描かないと高さがそろわない。
   * 「まだ対戦記録がありません」も棒にする(届くまでは、記録が無いと言い切らない)。
   */
  skeleton?: boolean;
};

/*
 * デッキ詳細の「対戦成績」の中身。実体(DeckById)と骨格(DeckUsageStatSkeleton)で共有する。
 * 親の縦並び(gap-3)にそのまま並べるため、まとめる要素を置かない。
 */
export default function DeckUsageStatPanel({ stat, skeleton = false }: Props) {
  const ignoredCount = stat?.ignored_count ?? 0;
  // 不戦勝・不戦敗として勝率の集計から外した対戦数
  const defaultMatchCount = stat?.default_match_count ?? 0;
  // 対戦単位で集計から外した対戦数(記録ごと外したぶんは ignoredCount)
  const ignoredMatchCount = stat?.ignored_match_count ?? 0;

  if (stat && stat.count > 0) {
    const ignoredChip = (
      // 記録カードの「集計対象外」チップと同じ塗り(solid)・同じ warning で揃える
      <Chip
        size="sm"
        variant="solid"
        color="warning"
        className="h-5 text-[0.625rem] font-bold"
      >
        ⚠ 集計対象外 {ignoredCount}件
      </Chip>
    );

    return (
      <>
        <div className="flex items-center gap-3">
          <WinRateRing winRate={stat.win_rate} skeleton={skeleton} />

          {/* 対戦数・勝ち・負け。勝率リングの右を横いっぱいに使い、下の先攻/後攻の枠と同じ地で並べる。
              読み上げには「20戦 11勝 9敗」とまとめて伝える(骨格では数字を伝えない) */}
          <dl
            aria-label={skeleton ? undefined : `${stat.count}戦 ${stat.wins}勝 ${stat.losses}敗`}
            className="grid min-w-0 flex-1 grid-cols-3 gap-2 self-stretch"
          >
            <CountTile label="対戦" value={stat.count} skeleton={skeleton} />
            <CountTile
              label="勝ち"
              value={stat.wins}
              valueClass="text-success"
              skeleton={skeleton}
            />
            <CountTile
              label="負け"
              value={stat.losses}
              valueClass="text-danger"
              skeleton={skeleton}
            />
          </dl>
        </div>

        {/* 先攻/後攻の内訳 */}
        {stat.game_count > 0 && (
          <div className="grid grid-cols-2 gap-2">
            <TurnOrderBox
              label="先攻"
              count={stat.go_first_count}
              rate={stat.go_first_rate}
              winRate={stat.go_first_win_rate}
              overallWinRate={stat.win_rate}
              skeleton={skeleton}
            />
            <TurnOrderBox
              label="後攻"
              count={stat.go_second_count}
              rate={1 - stat.go_first_rate}
              winRate={stat.go_second_win_rate}
              overallWinRate={stat.win_rate}
              skeleton={skeleton}
            />
          </div>
        )}

        {defaultMatchCount > 0 && (
          <span className="text-[0.625rem] text-default-400">
            <Text skeleton={skeleton}>
              不戦勝・不戦敗{defaultMatchCount}件を除いて集計しています
            </Text>
          </span>
        )}

        {ignoredMatchCount > 0 && (
          <span className="text-[0.625rem] text-default-400">
            <Text skeleton={skeleton}>
              集計対象外の対戦{ignoredMatchCount}件を除いて集計しています
            </Text>
          </span>
        )}

        {ignoredCount > 0 && (
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            {skeleton ? <ChipSkeleton>{ignoredChip}</ChipSkeleton> : ignoredChip}
            <span className="text-[0.625rem] text-default-400">
              <Text skeleton={skeleton}>勝率などの集計に未反映</Text>
            </span>
          </div>
        )}
      </>
    );
  }

  if (ignoredCount > 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-warning-200 bg-warning-100 px-3 py-4 text-center">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-warning text-warning-foreground">
          <span aria-hidden className="text-base">
            ⚠
          </span>
        </span>
        <div className="text-tiny font-bold text-warning-700">
          <Text skeleton={skeleton}>集計対象外の記録が{ignoredCount}件あります</Text>
        </div>
        <div className="text-[0.625rem] text-warning-600/80">
          <Text skeleton={skeleton}>勝率・先攻/後攻などの集計には含まれていません</Text>
        </div>
      </div>
    );
  }

  // 不戦は対戦が行われていないため勝率を出せないが、記録はある。
  // 「まだ対戦記録がありません」と出すと事実に反するので分けて伝える。
  if (defaultMatchCount > 0) {
    return (
      <EmptyNotice
        title={`不戦勝・不戦敗のみ${defaultMatchCount}件です`}
        description="対戦していないため、勝率や先攻・後攻の集計には含まれません"
        skeleton={skeleton}
      />
    );
  }

  // 集計から外した対戦しか無い。これも記録はあるので「まだ対戦記録がありません」とは出さない
  if (ignoredMatchCount > 0) {
    return (
      <EmptyNotice
        title={`集計対象外の対戦のみ${ignoredMatchCount}件です`}
        description="集計から外しているため、勝率や先攻・後攻の集計には含まれません"
        skeleton={skeleton}
      />
    );
  }

  return (
    <EmptyNotice
      title="まだ対戦記録がありません"
      description="対戦を記録すると勝率や先攻・後攻の成績が見られます"
      skeleton={skeleton}
    />
  );
}
