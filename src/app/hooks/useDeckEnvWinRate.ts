"use client";

import { useMemo } from "react";

import useSWR from "swr";

import { WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";
import { fetchWeeklyUsage, findDeckPosition } from "@app/utils/deckEnv";
import { fingerprintKey } from "@app/utils/fingerprint";
import { lastWeekValue } from "@app/utils/week";

/*
 * 施策E-3: 自分のデッキのスプライトから、先週の環境での立ち位置(環境平均勝率)を引く。
 * 「暫定値の環境補完(借りて→返す)」で、個人勝率の錨となる同デッキの環境平均勝率に使う。
 * 組み合わせ単位の立ち位置だけを使うため、1体目でまとめた集計は取得しない。
 *
 * ふつうはサーバ描画で突き合わせまで済んだ値(seed)が渡ってくるので、それをそのまま返し、
 * ブラウザからは取りに行かない(週次の集計は数十 KB ある)。seed は「どの週・どのスプライトの組に
 * 対する値か」を持っていて、今の週・今のスプライトと一致するあいだだけ使う。先週の集計は
 * 週が変わるまで動かないので、戻る操作で使い回された seed でも一致していれば正しい。
 *
 * seed が使えないとき(サーバで取れなかった・スプライトを編集した・週をまたいだ)だけ、
 * ブラウザから取る:
 *   - 先週の使用率はデッキによらず同じものなので、デッキ本体の取得を待たずに取り始める。
 *     デッキを待ってから取ると、環境平均だけが毎回遅れて届き、価値メーターの中身が
 *     後から差し替わる。突き合わせだけを、デッキが届いてから行う
 *   - ただし seed があるうちは、デッキが届いて一致を確かめるまで取りに行かない(たいてい一致する)
 *   - スプライト未設定のデッキは突き合わせる相手が無いので取らない
 *   - SWR で持ち、同じ週のあいだは取り直さない。失敗は「引けなかった」として扱い
 *     (価値メーターは環境併記なしで出す)、キャッシュに残さないので次に開いたとき取り直す
 */
export type DeckEnvSeed = { week: string; spriteKey: string; winRate: number | null };

export function useDeckEnvWinRate(
  enabled: boolean,
  // デッキのスプライト ID。デッキがまだ届いていなければ null
  spriteIds: string[] | null | undefined,
  seed?: DeckEnvSeed | null,
): {
  // 同デッキの環境平均勝率(0〜1)。引けない(圏外・スプライト未設定・取得失敗)なら null
  winRate: number | null;
  // 結果が決まったか(取れた、または取れないと分かった)。false のあいだは取得中
  ready: boolean;
} {
  const week = lastWeekValue();
  // スプライトの組を表す文字列(並び・重複によらない)。デッキ未着なら null、未設定なら ""
  const spriteKey = spriteIds ? fingerprintKey(spriteIds) : null;

  const seedUsable = !!seed && seed.week === week;
  const seeded = seedUsable && seed.spriteKey === spriteKey;
  const waitingForDeck = seedUsable && spriteKey === null;
  const shouldFetch = enabled && !seeded && !waitingForDeck && spriteKey !== "";

  const { data, error } = useSWR<WeeklyDeckUsageStatType, Error>(
    shouldFetch ? ["deck-meta-weekly-usage", week, "exact"] : null,
    () => fetchWeeklyUsage(week, "exact"),
    {
      revalidateOnFocus: false,
      revalidateIfStale: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
    },
  );

  // 同じスプライトの組なら突き合わせをやり直さない(配列は描画ごとに作り直される)
  const fetchedWinRate = useMemo(() => {
    if (!data || !spriteKey) return null;

    // spriteKey は ID をカンマでつないだもの(fingerprintKey)なので、分ければ ID に戻る
    return findDeckPosition(data, spriteKey.split(","))?.row.win_rate ?? null;
  }, [data, spriteKey]);

  if (!enabled || spriteKey === "") return { winRate: null, ready: true };
  if (seeded) return { winRate: seed.winRate, ready: true };
  if (!shouldFetch) return { winRate: null, ready: false };

  return { winRate: fetchedWinRate, ready: data !== undefined || error !== undefined };
}
