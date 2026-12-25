"use client";

import { NativeSelect, OptionChip, OptionChipGroup } from "@app/components/molecules/ListFilter/ListFilterParts";

import { EnvironmentType } from "@app/types/environment";
import { StandardRegulationType } from "@app/types/standard_regulation";
import {
  EMPTY_LIST_FILTER_PERIOD,
  ListFilterPeriod,
  recordListEnvironmentFallbackLabel,
  recordListMarkFallbackLabel,
  recordListMonthLabel,
  recordListSeasonLabel,
  recordListYearLabel,
} from "@app/utils/recordListFilter";
import { currentYearMonth } from "@app/utils/yearMonth";

type PeriodMode = "none" | "year" | "month" | "env" | "season" | "mark";

// 期間の選択肢(useRecordListFilterOptions が返すもののうち、期間に使うもの)
export type ListFilterPeriodOptions = {
  monthOptions: ReadonlyArray<{ value: string; label: string }>;
  yearOptions: readonly string[];
  environmentOptions: readonly EnvironmentType[];
  seasonOptions: ReadonlyArray<{ value: string; label: string }>;
  currentSeason: string;
  markOptions: readonly StandardRegulationType[];
  currentMark: string;
};

type Props = {
  // いま選んでいる期間(month・year・env・season・mark のどれか1つ。ほかの項目を持つ条件をそのまま渡してよい)
  value: ListFilterPeriod;
  // 選び直した期間(5つの項目をすべて持つ。選んでいない項目は空文字)
  onChange: (period: ListFilterPeriod) => void;
  options: ListFilterPeriodOptions;
};

/*
 * 期間の選び方(指定なし・月別・年別・対戦環境・シーズン・レギュレーションマーク)と、その値の選択欄。
 * 記録一覧の「期間」と、デッキ一覧の「記録での使用」の期間で共通。期間はどれか1つだけ効く。
 */
export default function ListFilterPeriodField({ value, onChange, options }: Props) {
  const {
    monthOptions,
    yearOptions,
    environmentOptions,
    seasonOptions,
    currentSeason,
    markOptions,
    currentMark,
  } = options;

  const mode: PeriodMode = value.month
    ? "month"
    : value.year
      ? "year"
      : value.env
        ? "env"
        : value.season
          ? "season"
          : value.mark
            ? "mark"
            : "none";

  // 期間はどれか1つだけ。選ぶと、ほかの選び方の値は外す
  const set = (patch: Partial<ListFilterPeriod>) => onChange({ ...EMPTY_LIST_FILTER_PERIOD, ...patch });

  const changeMode = (next: PeriodMode) => {
    if (next === "none") set({});
    // 年月は当月、対戦環境・シーズン・レギュレーションはいまのもの(取れなければ新しい順の先頭)から始める
    if (next === "year") set({ year: value.year || currentYearMonth().slice(0, 4) });
    if (next === "month") set({ month: value.month || currentYearMonth() });
    if (next === "env") set({ env: value.env || environmentOptions[0]?.id || "" });
    if (next === "season") set({ season: value.season || currentSeason || seasonOptions[0]?.value || "" });
    if (next === "mark") set({ mark: value.mark || currentMark || markOptions[0]?.id || "" });
  };

  return (
    <>
      {/* 6つは狭い画面の1行に収まらないので折り返す(行の数は選択によらず同じ) */}
      <OptionChipGroup>
        <OptionChip selected={mode === "none"} onPress={() => changeMode("none")}>
          指定なし
        </OptionChip>
        <OptionChip selected={mode === "month"} onPress={() => changeMode("month")}>
          月別
        </OptionChip>
        <OptionChip selected={mode === "year"} onPress={() => changeMode("year")}>
          年別
        </OptionChip>
        <OptionChip
          selected={mode === "env"}
          onPress={() => changeMode("env")}
          isDisabled={environmentOptions.length === 0}
        >
          対戦環境
        </OptionChip>
        <OptionChip
          selected={mode === "season"}
          onPress={() => changeMode("season")}
          isDisabled={seasonOptions.length === 0}
        >
          シーズン
        </OptionChip>
        <OptionChip
          selected={mode === "mark"}
          onPress={() => changeMode("mark")}
          isDisabled={markOptions.length === 0}
        >
          レギュレーションマーク
        </OptionChip>
      </OptionChipGroup>
      {/* 「指定なし」でも欄は出したままにする(切り替えでシートの高さと下の項目の位置が変わらないように) */}
      {mode === "none" && (
        <NativeSelect name="期間" value="" onChange={() => {}} isDisabled>
          <option value="">すべての期間</option>
        </NativeSelect>
      )}
      {mode === "year" && (
        <NativeSelect name="年" value={value.year} onChange={(year) => set({ year })}>
          {/* 起点より前の年が URL から来たときも、選択中の値として出す */}
          {!yearOptions.includes(value.year) && (
            <option value={value.year}>{recordListYearLabel(value.year)}</option>
          )}
          {yearOptions.map((year) => (
            <option key={year} value={year}>
              {recordListYearLabel(year)}
            </option>
          ))}
        </NativeSelect>
      )}
      {mode === "month" && (
        <NativeSelect name="年月" value={value.month} onChange={(month) => set({ month })}>
          {/* 起点より前の月が URL から来たときも、選択中の値として出す */}
          {!monthOptions.some((option) => option.value === value.month) && (
            <option value={value.month}>{recordListMonthLabel(value.month)}</option>
          )}
          {monthOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      )}
      {mode === "env" && (
        <NativeSelect name="対戦環境" value={value.env} onChange={(env) => set({ env })}>
          {/* 選択肢に無い環境(まだ始まっていない環境など)が URL から来たときも、選択中の値を保つ */}
          {value.env && !environmentOptions.some((env) => env.id === value.env) && (
            <option value={value.env}>{recordListEnvironmentFallbackLabel(value.env)}</option>
          )}
          {environmentOptions.map((env) => (
            <option key={env.id} value={env.id}>
              『{env.title}』
            </option>
          ))}
        </NativeSelect>
      )}
      {mode === "season" && (
        <NativeSelect name="シーズン" value={value.season} onChange={(season) => set({ season })}>
          {/* 選択肢に無いシーズンが URL から来たときも、選択中の値を保つ */}
          {!seasonOptions.some((option) => option.value === value.season) && (
            <option value={value.season}>{recordListSeasonLabel(value.season)}</option>
          )}
          {seasonOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      )}
      {mode === "mark" && (
        <NativeSelect name="レギュレーションマーク" value={value.mark} onChange={(mark) => set({ mark })}>
          {/* 選択肢に無いレギュレーションマークが URL から来たときも、選択中の値を保つ */}
          {!markOptions.some((mark) => mark.id === value.mark) && (
            <option value={value.mark}>{recordListMarkFallbackLabel(value.mark)}</option>
          )}
          {markOptions.map((mark) => (
            <option key={mark.id} value={mark.id}>
              『{mark.marks}』
            </option>
          ))}
        </NativeSelect>
      )}
    </>
  );
}
