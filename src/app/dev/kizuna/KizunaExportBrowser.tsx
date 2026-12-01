"use client";

import { useMemo, useState } from "react";

import { Button, Card, CardBody, Chip } from "@heroui/react";

import KizunaDeckSprites from "@app/components/molecules/KizunaDeckSprites";
import KizunaRadarChart from "@app/components/molecules/Kizuna/KizunaRadarChart";
import {
  countByTier,
  filterDecks,
  memoRate,
  SORT_OPTIONS,
  sortDecks,
  winRate,
  type DeckFilter,
  type SortKey,
} from "@app/dev/kizuna/filterDecks";
import type { DevKizunaDeck, DevKizunaExport } from "@app/dev/kizuna/types";
import { kizunaMetricLabel, kizunaTierOf } from "@app/utils/kizuna";

/*
 * 作業機専用のきずな一覧（/dev/kizuna）。本番から書き出した全デッキのきずなを、
 * デッキ詳細ページと同じ灯火つきのスプライトとレーダーチャートで並べる。
 *
 * きずなLv.の算出アルゴリズムを調整するときに、数値の表（core-apiserver の list-kizuna）
 * だけでは分からない「見た目の分布」を確かめるためのもの。
 */

// 一度に描くカードの数。全部（千件超）を一度に描くとレーダーチャートの SVG で重くなる
const PAGE_SIZE = 60;

const KIZUNA_MAX_LEVEL = 255;

// 指標の短い名前（カードの点の並び用）
const METRIC_SHORT: Record<string, string> = {
  loyalty: "逆境",
  devotion: "一途",
  care: "手入",
  days: "同行",
  trust: "託し",
  narrative: "語り",
};

type Props = {
  data: DevKizunaExport;
};

export default function KizunaExportBrowser({ data }: Props) {
  const [filter, setFilter] = useState<DeckFilter>({
    tier: null,
    minMatches: 0,
    userId: null,
    includeArchived: true,
  });
  const [sortKey, setSortKey] = useState<SortKey>("level");
  const [ascending, setAscending] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  // 対戦数の入力欄の文字列。数値だけで持つと、欄を空にした瞬間に 0 が入り「010」のようになる
  const [minMatchesText, setMinMatchesText] = useState("0");

  // 段階の件数は段階以外の条件で絞った結果で数える（段階を選んでも他の段階の件数が見える）
  const withoutTier = useMemo(() => filterDecks(data.decks, { ...filter, tier: null }), [data.decks, filter]);
  const tierCounts = useMemo(() => countByTier(withoutTier), [withoutTier]);
  const shown = useMemo(
    () => sortDecks(filterDecks(data.decks, filter), sortKey, ascending),
    [data.decks, filter, sortKey, ascending],
  );

  const updateFilter = (patch: Partial<DeckFilter>) => {
    setFilter((f) => ({ ...f, ...patch }));
    setVisible(PAGE_SIZE);
  };

  return (
    <div className="flex flex-col gap-4 px-3 py-4">
      <div className="flex flex-col gap-1">
        <h1 className="font-bold text-large">きずな一覧（作業機専用）</h1>
        <p className="text-tiny text-default-500">
          本番から書き出した値です。ユーザー・デッキのIDは置き換えてあり、本物のIDではありません。
          このページは開発サーバ（pnpm dev）でだけ表示され、本番のビルドには含まれません。
        </p>
        <p className="text-tiny text-default-400 break-all">
          {data.path} ／ 書き出し {data.exportedAtLabel} ／ 版 {data.revision.slice(0, 7) || "-"} ／{" "}
          {data.userCount}人・{data.decks.length}デッキ
        </p>
        {data.skipped.map((s) => (
          <p key={s.path} className="text-tiny text-warning-600">
            より新しい {s.path} は読めなかったため、上のファイルを表示しています（{s.reason}）
          </p>
        ))}
        {data.failedUsers > 0 && (
          <p className="text-tiny text-danger">
            書き出し時に {data.failedUsers} 人の集計に失敗しています（その人のデッキは入っていません）
          </p>
        )}
      </div>

      {/* 段階で絞る。件数は段階以外の条件で絞った結果 */}
      <div className="flex flex-wrap gap-2">
        <Chip
          as="button"
          variant={filter.tier === null ? "solid" : "flat"}
          color={filter.tier === null ? "warning" : "default"}
          onClick={() => updateFilter({ tier: null })}
        >
          すべて {withoutTier.length}
        </Chip>
        {tierCounts.map((t) => (
          <Chip
            key={t.name}
            as="button"
            variant={filter.tier === t.name ? "solid" : "flat"}
            color={filter.tier === t.name ? "warning" : "default"}
            onClick={() => updateFilter({ tier: t.name })}
          >
            {t.name}（{t.min}〜） {t.count}
          </Chip>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-small">
        <label className="flex items-center gap-1">
          並び順
          <select
            className="rounded-medium border border-default-300 bg-content1 px-2 py-1"
            value={sortKey}
            onChange={(e) => {
              setSortKey(e.target.value as SortKey);
              setVisible(PAGE_SIZE);
            }}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          variant="flat"
          onPress={() => {
            setAscending((v) => !v);
            // 並びが変わるので、描くカードを最初の60件に戻す（数百枚の図を一度に描き直さない）
            setVisible(PAGE_SIZE);
          }}
        >
          {ascending ? "小さい順" : "大きい順"}
        </Button>
        <label className="flex items-center gap-1">
          対戦数
          <input
            type="number"
            min={0}
            className="w-16 rounded-medium border border-default-300 bg-content1 px-2 py-1"
            value={minMatchesText}
            onChange={(e) => {
              setMinMatchesText(e.target.value);
              // 空や数字でない間は 0 として絞り込む（欄の文字はそのまま残す）
              updateFilter({ minMatches: Math.max(0, Math.floor(Number(e.target.value)) || 0) });
            }}
          />
          戦以上
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={filter.includeArchived}
            onChange={(e) => updateFilter({ includeArchived: e.target.checked })}
          />
          アーカイブ済みも含める
        </label>
        {filter.userId && (
          <Chip onClose={() => updateFilter({ userId: null })} variant="flat" color="primary">
            ユーザー {filter.userId} のデッキだけ
          </Chip>
        )}
      </div>

      <p className="text-small text-default-500">{shown.length} デッキ</p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {shown.slice(0, visible).map((deck) => (
          <DeckKizunaCard
            key={deck.deckId}
            deck={deck}
            onSelectUser={(userId) => updateFilter({ userId, tier: null })}
          />
        ))}
      </div>

      {shown.length > visible && (
        <Button variant="flat" onPress={() => setVisible((v) => v + PAGE_SIZE)}>
          もっと見る（残り {shown.length - visible}）
        </Button>
      )}
      {shown.length === 0 && <p className="text-small text-default-500">該当するデッキはありません。</p>}
    </div>
  );
}

function DeckKizunaCard({
  deck,
  onSelectUser,
}: {
  deck: DevKizunaDeck;
  onSelectUser: (userId: string) => void;
}) {
  const tier = kizunaTierOf(deck.level);
  const ratio = Math.min(1, Math.max(0, deck.level / KIZUNA_MAX_LEVEL));

  return (
    <Card className="w-full">
      <CardBody className="flex flex-col gap-2 p-3">
        {/* デッキ詳細ページと同じ、灯火つき・段階でゆれるスプライト */}
        <div className="flex items-center justify-between gap-2">
          <div className="py-2 pl-2">
            <KizunaDeckSprites sprites={deck.sprites} size={52} level={deck.level} />
          </div>
          <div className="flex flex-col items-end gap-0.5 text-right">
            <div className="flex items-baseline gap-1">
              <span className="font-black text-3xl leading-none tabular-nums text-amber-500 dark:text-amber-400">
                {deck.level}
              </span>
              <span className="text-tiny text-default-400">/ {KIZUNA_MAX_LEVEL}</span>
            </div>
            <span className="font-bold text-small">{tier.name}</span>
          </div>
        </div>

        <div className="h-1 w-full overflow-hidden rounded-full bg-default-200">
          <div
            className="h-full rounded-full bg-linear-to-r from-rose-500 to-amber-400"
            style={{ width: `${ratio * 100}%` }}
          />
        </div>

        {/* デッキ詳細ページと同じレーダーチャート（画面のテーマに追従）。
            図は親の幅いっぱいに広がるので、スマホのデッキ詳細ページと同じくらいの幅に抑え、
            一画面に並ぶデッキの数を増やす */}
        <div className="mx-auto w-full max-w-[300px]">
          <KizunaRadarChart
            tone="adaptive"
            metrics={deck.metrics.map((m) => ({
              key: m.key,
              label: kizunaMetricLabel(m.key),
              value: m.value,
            }))}
          />
        </div>

        <div className="grid grid-cols-6 gap-1 text-center">
          {deck.metrics.map((m) => (
            <div key={m.key} className="flex flex-col" title={`${kizunaMetricLabel(m.key)} ${m.points} / ${m.max_points} 点`}>
              <span className="text-[0.625rem] text-default-400">{METRIC_SHORT[m.key] ?? m.key}</span>
              <span className="text-tiny font-bold tabular-nums text-default-600">{m.points}</span>
            </div>
          ))}
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-tiny text-default-600">
          <Stat label="対戦">
            {deck.matchCount}戦
            {deck.matchCount > 0 && `・勝率${Math.round(winRate(deck) * 100)}%`}
          </Stat>
          <Stat label="日数">{deck.eventDayCount}日</Stat>
          <Stat label="コード">
            {deck.deckCodeCount}（大会前{deck.eveCodeCount}）
          </Stat>
          <Stat label="メモ">
            {deck.matchCount > 0 ? `${Math.round(memoRate(deck) * 100)}%` : "-"}
            {deck.matchMemoCount > 0 && `・${deck.matchMemoLength}字`}
          </Stat>
          <Stat label="舞台">{deck.topStage ?? "-"}</Stat>
          <Stat label="登録">
            {deck.createdAt || "-"}
            {deck.archived && "（アーカイブ）"}
          </Stat>
        </dl>

        <div className="flex items-center justify-between gap-2 border-t border-default-100 pt-1.5 text-[0.625rem] text-default-400">
          <button
            type="button"
            className="underline decoration-dotted hover:text-primary"
            onClick={() => onSelectUser(deck.userId)}
            title="このユーザーのデッキだけを表示（一途度・逆境ロイヤルティはこれらとの比較で決まる）"
          >
            {deck.userId}
          </button>
          <span>{deck.deckId}</span>
        </div>
      </CardBody>
    </Card>
  );
}

// 集計の項目名は4列でも切れないよう短くしている（日数＝記録のある日数、コード＝デッキコードの数、
// メモ＝対戦メモの記入率と総文字数、舞台＝いちばん格の高い舞台）
function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 gap-1">
      <dt className="shrink-0 text-default-400">{label}</dt>
      <dd className="truncate">{children}</dd>
    </div>
  );
}
