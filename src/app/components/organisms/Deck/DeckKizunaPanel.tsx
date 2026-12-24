"use client";

import { useState } from "react";

import { Button, Card, CardBody, CardHeader } from "@heroui/react";
import { LuChartBar, LuRadar } from "react-icons/lu";

import PulseBar from "@app/components/atoms/PulseBar";
import TextSkeleton from "@app/components/atoms/TextSkeleton";
import KizunaRadarChart from "@app/components/molecules/Kizuna/KizunaRadarChart";
import { kizunaMetricLabel, kizunaTierOf } from "@app/utils/kizuna";
import { KizunaDeckType } from "@app/types/kizuna";

type BreakdownView = "bar" | "radar";

/*
 * デッキ詳細ページの「きずな」。
 *
 * 一覧カードではきずなLv.と段階名までしか出せないが、このページは1デッキに
 * 紙面を割けるため、何がその数値を作ったのか（6指標の内訳）まで見せる。
 *
 * 勝率は「そのデッキが強かったか」を、きずなは「どう歩んできたか」を語る。
 * このページでは対戦成績カードと並ぶ位置に置き、両方が対等に読めるようにする。
 */

const KIZUNA_MAX_LEVEL = 255;

type Props = {
  kizuna: KizunaDeckType;
};

// カードの見出し。固定文言なので骨格でもそのまま出す
function KizunaPanelHeader() {
  return (
    <CardHeader className="flex items-baseline justify-between gap-2 px-3 pt-3 pb-1">
      <span className="font-bold text-medium">きずな</span>
      <span className="text-tiny text-default-400">勝率では測れない歩み</span>
    </CardHeader>
  );
}

// 算出方法は暫定であり、同じ記録でも数値が変わりうる（KIZUNA_PLAN.md §4）。
// 数値を出す画面には必ず明記する。
function KizunaNote() {
  return (
    <p className="text-[0.625rem] leading-relaxed text-default-400">
      6指標の合計がきずなLv.です。勝率は含まれません。
      きずなはβ版のため、算出方法は今後変更される場合があります。
    </p>
  );
}

export default function DeckKizunaPanel({ kizuna }: Props) {
  const tier = kizunaTierOf(kizuna.level);
  const ratio = Math.min(1, Math.max(0, kizuna.level / KIZUNA_MAX_LEVEL));
  const [breakdownView, setBreakdownView] = useState<BreakdownView>("radar");

  return (
    <Card className="w-full">
      <KizunaPanelHeader />

      <CardBody className="flex flex-col gap-3 px-3 pt-1 pb-3">
        {/* 数値と段階名。灯の色（amber）で、一覧カードや結果カードと揃える */}
        <div className="flex items-end justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="font-black text-4xl leading-none tabular-nums text-amber-500 dark:text-amber-400">
              {kizuna.level}
            </span>
            <span className="text-tiny text-default-400">/ {KIZUNA_MAX_LEVEL}</span>
          </div>
          <div className="flex flex-col items-end gap-0.5 text-right">
            <span className="font-bold text-medium">{tier.name}</span>
            <span className="text-tiny text-default-500">{tier.message}</span>
          </div>
        </div>

        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-default-200"
          role="meter"
          aria-valuenow={kizuna.level}
          aria-valuemin={0}
          aria-valuemax={KIZUNA_MAX_LEVEL}
          aria-label="きずなLv."
        >
          <div
            className="h-full rounded-full bg-linear-to-r from-rose-500 to-amber-400"
            style={{ width: `${ratio * 100}%` }}
          />
        </div>

        {/* 内訳。6指標の獲得点を足すと、そのままきずなLv.になる。
            満点は出さない（％と点が並ぶと、意味の違う数字が2つ並んで読めなくなる）。
            バー（数値の正確さ）とレーダー（6指標の「かたち」）は伝わるものが違うため、
            両方を常に出さずトグルで切り替える（カードの縦幅を圧迫しないため）。 */}
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex justify-end gap-1">
            <Button
              isIconOnly
              size="sm"
              variant={breakdownView === "radar" ? "flat" : "light"}
              color={breakdownView === "radar" ? "warning" : "default"}
              aria-label="内訳をレーダーチャートで表示"
              aria-pressed={breakdownView === "radar"}
              onPress={() => setBreakdownView("radar")}
            >
              <LuRadar className="h-4 w-4" />
            </Button>
            <Button
              isIconOnly
              size="sm"
              variant={breakdownView === "bar" ? "flat" : "light"}
              color={breakdownView === "bar" ? "warning" : "default"}
              aria-label="内訳をバーで表示"
              aria-pressed={breakdownView === "bar"}
              onPress={() => setBreakdownView("bar")}
            >
              <LuChartBar className="h-4 w-4" />
            </Button>
          </div>

          {/*
            2つの表示を同じ枠に重ね、切り替えてもカードの高さを変えない(以前はレーダーの
            チャートのぶんだけ高さが変わり、切り替えるたびに下のカードが上下に動いていた)。
            枠の高さはレーダー表示で決まる。レーダー表示は棒グラフのあいだも見えない形で
            置いたままにし、棒グラフはその高さいっぱいに6本を並べる。
          */}
          <div className="grid">
            <div
              className={`col-start-1 row-start-1 flex flex-col gap-1.5 ${
                breakdownView === "radar" ? "" : "invisible"
              }`}
              aria-hidden={breakdownView !== "radar"}
              inert={breakdownView !== "radar"}
              data-testid="kizuna-breakdown-radar"
            >
              <KizunaRadarChart
                // このパネルはカードの地色（＝画面のテーマ）の上に置くため、
                // シェア画像の内訳カード（常に暗い地色）と違い配色をテーマに追従させる
                tone="adaptive"
                metrics={kizuna.metrics.map((metric) => ({
                  key: metric.key,
                  label: kizunaMetricLabel(metric.key),
                  value: metric.value,
                }))}
              />

              {kizuna.metrics.map((metric) => (
                <div key={metric.key} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-tiny text-default-500">
                    {kizunaMetricLabel(metric.key)}
                  </span>
                  <span className="w-7 shrink-0 text-right text-tiny font-bold tabular-nums text-default-600">
                    {metric.points}
                  </span>
                </div>
              ))}
            </div>

            {breakdownView === "bar" && (
              <div
                className="col-start-1 row-start-1 flex flex-col"
                data-testid="kizuna-breakdown-bar"
              >
                {kizuna.metrics.map((metric) => (
                  <div key={metric.key} className="flex min-h-0 flex-1 flex-col justify-center gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate text-small text-default-600">
                        {kizunaMetricLabel(metric.key)}
                      </span>
                      <span className="shrink-0 text-small font-bold tabular-nums text-default-700">
                        {metric.points}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-default-200">
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{
                          width: `${Math.min(1, Math.max(0, metric.value)) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <KizunaNote />
      </CardBody>
    </Card>
  );
}

/*
 * きずなカードの骨格(既定のレーダー表示の形)。文字の行は実物と同じ文字の箱に棒を置き、
 * レーダーは実物の SVG(viewBox 300×210)と同じ縦横比で場所を取る。
 *
 * 段階の一言は長さがまちまちで、幅 320px の端末では折り返すことがある。きずなLv.が分かって
 * いれば(level)、その段階の名前と一言を見えない形で敷いて行数をそろえる。
 */
export function DeckKizunaPanelSkeleton({ level }: { level?: number }) {
  const tier = level === undefined ? null : kizunaTierOf(level);

  return (
    <Card className="w-full">
      <KizunaPanelHeader />
      <CardBody aria-hidden className="flex flex-col gap-3 px-3 pt-1 pb-3">
        <div className="flex items-end justify-between gap-3">
          {level === undefined ? (
            <span className="font-black text-4xl leading-none">
              <PulseBar className="h-7 w-20" />
            </span>
          ) : (
            <div className="flex items-baseline gap-2">
              <span className="font-black text-4xl leading-none tabular-nums">
                <TextSkeleton>{level}</TextSkeleton>
              </span>
              <span className="text-tiny text-default-400">/ {KIZUNA_MAX_LEVEL}</span>
            </div>
          )}
          <div className="flex flex-col items-end gap-0.5 text-right">
            <span className="font-bold text-medium">
              {tier ? (
                <TextSkeleton>{tier.name}</TextSkeleton>
              ) : (
                <PulseBar className="h-3.5 w-24" />
              )}
            </span>
            <span className="text-tiny">
              {tier ? (
                <TextSkeleton>{tier.message}</TextSkeleton>
              ) : (
                <PulseBar className="h-2.5 w-36" />
              )}
            </span>
          </div>
        </div>

        <div className="h-1.5 w-full animate-pulse rounded-full bg-default-200" />

        <div className="flex flex-col gap-1.5 pt-1">
          {/* 表示の切り替え(size="sm" のアイコンボタン2つ) */}
          <div className="flex justify-end gap-1">
            {[0, 1].map((i) => (
              <div key={i} className="h-8 w-8 animate-pulse rounded-small bg-default-100" />
            ))}
          </div>
          <div className="flex aspect-[300/210] w-full items-center justify-center">
            <div className="aspect-square h-3/5 animate-pulse rounded-full bg-default-100" />
          </div>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-tiny">
              <span>
                <PulseBar className="h-2.5 w-20" />
              </span>
              <span>
                <PulseBar className="h-2.5 w-4" />
              </span>
            </div>
          ))}
        </div>

        <KizunaNote />
      </CardBody>
    </Card>
  );
}
