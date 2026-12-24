"use client";

import { SetStateAction, Dispatch } from "react";
import { useEffect, useRef, useState } from "react";

import { addToast, closeToast } from "@heroui/react";

import { LuChartNoAxesColumn, LuCheck, LuTriangleAlert } from "react-icons/lu";

import { RecordGetByIdResponseType } from "@app/types/record";
import { updateIgnoreStatsFlg } from "@app/components/organisms/Record/updateIgnoreStatsFlg";
import { RECORD_SETTING_DESCRIPTIONS } from "@app/components/organisms/Record/recordSettings";
import { triggerNotificationsRefresh } from "@app/utils/notificationEvents";
import { refreshPrefetchedPages } from "@app/utils/routerCacheClient";
import { refreshStats } from "@app/utils/statsClient";
import {
  applyWithScrollCompensation,
  findScrollContainer,
  forceRepaint,
} from "@app/utils/scrollRepaint";

type Props = {
  record: RecordGetByIdResponseType;
  setRecord: Dispatch<SetStateAction<RecordGetByIdResponseType | null>>;
  // ボードのパネル内に置く場合は true。外側のカード枠(border/bg/影/余白)を外す。
  flat?: boolean;
  // 説明文を出すか。パネルの見出し(「?」の吹き出し)や編集シート側に説明を置く場合は false。
  showDescription?: boolean;
  // 切り替えAPIの実行中かどうかを親へ通知する。
  // モーダル内で使う場合、更新中に閉じられて結果が見えなくなるのを防ぐために使う。
  onUpdatingChange?: (isUpdating: boolean) => void;
};

/*
 * 「この記録を戦績集計に含めるか」を切り替える設定カード。
 * 記録詳細ページと記録情報モーダルの双方で同一UIを使い、二択の
 * セグメントコントロールで「含める / 除外」を明示的に選択させる。
 * 選択と同時にAPIへ即時反映する。
 */
export default function IgnoreStatsFlgSetting({
  record,
  setRecord,
  flat = false,
  showDescription = true,
  onUpdatingChange,
}: Props) {
  const [isUpdating, setIsUpdating] = useState(false);
  const excluded = record.ignore_stats_flg;

  const rootRef = useRef<HTMLDivElement>(null);

  // 更新中フラグは親(モーダル)にも伝える。親は実行中の閉じる操作を無効化する。
  function updateIsUpdating(next: boolean) {
    setIsUpdating(next);
    onUpdatingChange?.(next);
  }

  /*
   * バナーの増減に伴ってスクロール位置が動く(ブラウザ側の切り詰め・アンカリングと、
   * select 内の applyWithScrollCompensation による補正)が、これらはユーザー操作に
   * よるスクロールではないため、iOS では位置だけが変わって再描画が走らず、変化前の
   * 描画が残って重なって見えることがある(対戦結果が崩れて見える原因)。
   * 反映後に再描画を明示的に要求して古い描画を捨てさせる。
   * 詳細は scrollRepaint.ts のコメントを参照。
   */
  const previouslyExcludedRef = useRef(excluded);
  useEffect(() => {
    const changed = previouslyExcludedRef.current !== excluded;
    previouslyExcludedRef.current = excluded;

    if (!changed) return;

    forceRepaint(findScrollContainer(rootRef.current) ?? document.body);
  }, [excluded]);

  async function select(nextIgnore: boolean) {
    // 既に選択中の状態、または更新中は何もしない
    if (isUpdating || nextIgnore === record.ignore_stats_flg) return;

    updateIsUpdating(true);

    // 切り替え中であることを示すトースト(完了/失敗時に閉じる)
    const loadingToastKey = addToast({
      title: "変更中",
      description: nextIgnore
        ? "この記録を戦績集計から除外しています…"
        : "この記録を戦績集計の対象に戻しています…",
      color: "primary",
      promise: new Promise(() => {}),
    });

    try {
      const ret = await updateIgnoreStatsFlg(record, nextIgnore);

      /*
       * 集計対象外バナーはスクロール領域(モーダル本体 / 記録詳細ページ)の先頭に
       * 出入りするため、素直に反映すると中身がそのぶん上下にずれる。Chrome は
       * スクロールアンカリングで自動補正するが iOS Safari は補正しないため、
       * この設定カードの画面上の位置を基準に、ずれたぶんだけ自分で戻す。
       */
      applyWithScrollCompensation(rootRef.current, () => {
        setRecord((prev) =>
          prev ? { ...prev, ignore_stats_flg: ret.ignore_stats_flg } : prev,
        );
      });

      if (loadingToastKey) closeToast(loadingToastKey);
      addToast({
        title: "変更完了",
        description: ret.ignore_stats_flg
          ? "この記録を戦績集計から除外しました"
          : "この記録を戦績集計の対象に戻しました",
        color: "success",
        timeout: 3000,
      });

      // 集計対象の切り替えは称号のtierを増減させうる(称号は永続化せず都度ライブ判定するため)。
      // サーバはこのPUTの中で称号獲得・喪失やランクアップ/ランクダウンの通知を作るので、
      // ポーリング(60秒)を待たずその場で通知ベルを再取得させる。
      triggerNotificationsRefresh();
      // 下に出ている戦績(ホームの各グラフ・デッキの戦績)を取り直させる
      refreshStats();
      // 先読みしたホーム(当月の戦績・戦績分析・称号)には切り替える前の描画が残っているので捨てる
      refreshPrefetchedPages();
    } catch (error) {
      console.error(error);
      if (loadingToastKey) closeToast(loadingToastKey);
      addToast({
        title: "変更失敗",
        description: "変更に失敗しました",
        color: "danger",
        timeout: 5000,
      });
    } finally {
      updateIsUpdating(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className={flat ? "" : "rounded-2xl border border-divider bg-content1 p-3 shadow-sm"}
    >
      {/* 見出し(ボードのパネル内ではパネル側の見出しを使うため省略) */}
      {!flat && (
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <LuChartNoAxesColumn className="h-3.5 w-3.5" />
          </span>
          <span className="text-sm font-bold">この記録の集計設定</span>
        </div>
      )}

      {showDescription && (
        <p className={`mb-2.5 text-tiny text-default-500 ${flat ? "" : "mt-1"}`}>
          {RECORD_SETTING_DESCRIPTIONS.ignoreStats}
        </p>
      )}

      {/* 二択セグメントコントロール */}
      <div
        role="radiogroup"
        aria-label="戦績集計の設定"
        className="grid grid-cols-2 gap-1 rounded-xl border border-divider bg-default-100 p-1"
      >
        <button
          type="button"
          role="radio"
          aria-checked={!excluded}
          disabled={isUpdating}
          onClick={() => select(false)}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition-colors ${
            !excluded
              ? "bg-content1 text-primary shadow-sm"
              : "text-default-500 hover:text-default-700"
          }`}
        >
          <LuCheck className="h-3.5 w-3.5 shrink-0" />
          集計に含める
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={excluded}
          disabled={isUpdating}
          onClick={() => select(true)}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition-colors ${
            excluded
              ? "bg-warning text-warning-foreground shadow-sm"
              : "text-default-500 hover:text-default-700"
          }`}
        >
          <LuTriangleAlert className="h-3.5 w-3.5 shrink-0" />
          集計から除外
        </button>
      </div>
    </div>
  );
}
