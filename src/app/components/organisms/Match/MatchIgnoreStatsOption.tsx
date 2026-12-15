"use client";

import { Switch } from "@heroui/react";

type Props = {
  // Switch の name。作成と編集のモーダルが同じページに並ぶので、呼び出し側で分ける
  name: string;
  isSelected: boolean;
  onValueChange: (value: boolean) => void;
  isDisabled?: boolean;
  // 記録ごと集計から外しているか(record.ignore_stats_flg)。true なら、この設定に
  // 関係なく集計に入らないことを添える。記録を持っていない呼び出し側は渡さない
  recordIgnored?: boolean;
};

/*
 * 「この対戦を戦績集計に含めない」の切り替え。対戦の作成・編集のモーダルで使う。
 *
 * レギュレーション外のカードを使われた・イカサマをされたといった1戦を、記録には残したまま
 * 勝率などの数字にだけ入れないためのもの(記録単位の「この記録を戦績集計に含めない」の対戦版)。
 *
 * 見た目は記録作成の IgnoreStatsOption(templates/RecordCreate.tsx)に揃えてある。ON にしたときの
 * 注意は行を増やさず説明文と差し替え、どちらも <br /> で2行に揃えて高さを変えない
 * (切り替えた瞬間に下の要素が動かないように)。文言を変えるときは2行に収まる長さを保つこと。
 * 条件付きのクラスはテンプレート文字列で書く(HeroUI の cn は text-tiny を落とす)。
 */
export default function MatchIgnoreStatsOption({
  name,
  isSelected,
  onValueChange,
  isDisabled = false,
  recordIgnored = false,
}: Props) {
  return (
    <div className="flex flex-col gap-1">
      <div
        className={`flex items-center justify-between gap-4 rounded-lg border px-3 py-2.5 transition-colors ${
          isSelected ? "border-warning/40 bg-warning/10" : "border-divider bg-default-50"
        }`}
      >
        <div className="flex min-w-0 flex-col gap-0.5">
          <span
            className={`text-sm font-bold transition-colors ${isSelected ? "text-warning" : ""}`}
          >
            この対戦を戦績集計に含めない
          </span>

          <span
            className={`min-h-8 text-tiny transition-colors ${
              isSelected ? "font-bold text-warning" : "text-default-500"
            }`}
          >
            {isSelected ? (
              <>
                ⚠ 勝率・デッキ使用率などに反映されません。
                <br />
                対戦結果は記録に残ります。
              </>
            ) : (
              <>
                レギュレーション外のカードを使われた
                <br />
                試合などを、勝率の計算から外せます。
              </>
            )}
          </span>
        </div>
        <Switch
          name={name}
          size="sm"
          isSelected={isSelected}
          isDisabled={isDisabled}
          onValueChange={onValueChange}
          aria-label="この対戦を戦績集計から除外する"
        />
      </div>

      {recordIgnored && (
        <p className="px-1 text-tiny text-default-500">
          この記録は記録ごと集計から外しているため、どちらでも集計には入りません。
        </p>
      )}
    </div>
  );
}
