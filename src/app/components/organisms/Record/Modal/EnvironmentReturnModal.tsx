"use client";

import { ModalContent, ModalBody, Button } from "@heroui/react";
import { LuFilePen } from "react-icons/lu";

import { Modal } from "@app/components/atoms/AppModal";
import PokemonSprite from "@app/components/atoms/PokemonSprite";
import { getDeckSpriteBySlot } from "@app/utils/deckSprite";
import { MatchPokemonSpriteType } from "@app/types/pokemon_sprite";
import { OpponentMatchup, OpponentMatchupCounts } from "@app/utils/deckMatchup";

// 施策E-1: 対戦結果を保存した直後に、下からせり上がるシート。
// 現在の対戦環境で、使用デッキがその相手のデッキに何勝何敗・勝率何%かを返し、
// 「1戦の記録」を「相手との相性が見えてくる記録」に変える。
// 親は「使用デッキと相手のスプライトがあり、記録が現在の対戦環境に入っている」ときに開く
// (数字の用意は utils/deckMatchup の fetchOpponentMatchup)。数字には今の1戦が含まれる。

type CtaConfig = { label: string; onPress: () => void };

type Props = {
  isOpen: boolean;
  // 完了の合図(チップ)に出す文言。例: "記録できました" / "対戦結果を追加しました"
  savedLabel: string;
  opponentName: string;
  opponentSprites: MatchPokemonSpriteType[];
  // 現在の対戦環境での、使用デッキ対この相手のデッキの通算(今の1戦を含む)
  matchup: OpponentMatchup;
  victory: boolean;
  // 今の1戦が引き分け(BO3のダブルドローなど)か
  draw?: boolean;
  // CTA はフローごとに差し替える(クイック記録=記録を見る/続けて追加、通常追加=続けて追加/閉じる)。
  primaryCta: CtaConfig;
  secondaryCta?: CtaConfig;
};

// 「〇連勝中！」を出す連勝の下限。1勝は連勝と呼ばない
export const MIN_WIN_STREAK = 2;

// 今の1戦で連勝が続いているときの連勝数。勝っていない・数えられない・下限未満なら null
export function activeWinStreak(
  m: Pick<OpponentMatchupCounts, "winStreak">,
  victory: boolean,
  draw = false,
): number | null {
  if (!victory || draw) return null;
  return m.winStreak != null && m.winStreak >= MIN_WIN_STREAK ? m.winStreak : null;
}

/*
 * 今の1戦の勝敗と通算から、意味づけの一言を選ぶ。
 * 負けは煽らず健闘を肯定する(きずなの逆境思想・KIZUNA_ALGORITHM.md)。
 * 連勝中は「〇連勝中！」を1行目に置き、2行目で通算の様子を添える。
 * 改行(\n)は whitespace-pre-line で表示する。
 */
export function matchupVerdict(
  m: Pick<OpponentMatchupCounts, "count" | "wins" | "losses" | "winRate" | "winStreak">,
  victory: boolean,
  draw = false,
): string {
  const leading = m.winRate != null && m.winRate > 0.5;
  const streak = activeWinStreak(m, victory, draw);
  if (streak != null) {
    const sub =
      m.losses === 0 ? "まだ負けなし！" : leading ? "勝ち越しています。" : "負け越しから巻き返し中！";
    return `この相手に${streak}連勝中！\n${sub}`;
  }
  if (draw) {
    return m.count === 1 ? "初めての相手と引き分け。\nよく戦いました。" : "引き分け。よく戦いました。";
  }
  if (victory) {
    if (m.count === 1) return "初めての相手に勝てました！";
    if (m.wins === 1) return "この相手に初勝利！";
    if (m.losses === 0) return "この相手にまだ負けなし！";
    if (leading) return "この相手に勝ち越しています！";
    return "手強い相手から1勝をもぎ取りました！";
  }
  if (m.count === 1) return "初めての相手。よく戦いました。";
  if (m.wins === 0) return "まだ勝てていない相手。\n次の1勝を目指しましょう。";
  if (leading) return "勝ち越している相手。\n次は取り返しましょう。";
  return "手強い相手でした。よく戦いました。";
}

export default function EnvironmentReturnModal({
  isOpen,
  savedLabel,
  opponentName,
  opponentSprites,
  matchup,
  victory,
  draw = false,
  primaryCta,
  secondaryCta,
}: Props) {
  const { count, wins, losses, draws, winRate } = matchup;
  const streaking = activeWinStreak(matchup, victory, draw) != null;
  const verdictIcon = draw ? "🤝" : streaking ? "🔥" : victory ? "🎉" : "🛡️";
  const verdictMsg = matchupVerdict(matchup, victory, draw);
  // 意味づけの色。引き分けは負けと同じ控えめな色に寄せる
  const good = victory && !draw;

  return (
    <Modal
      isOpen={isOpen}
      placement="bottom"
      size="md"
      hideCloseButton
      isDismissable={false}
      isKeyboardDismissDisabled
    >
      <ModalContent>
        <ModalBody className="gap-4 px-3 py-6">
          {/* 見出し + 保存できた合図(この演出自体が完了通知なので別途トーストは出さない) */}
          {/* 合図のチップは見出しの行にだけ置き、環境名の行には横幅いっぱいを使わせる
              (チップの横に置くと、長い環境名が「…環境」で/の成績」のように半端な所で折れる) */}
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold tracking-tight min-w-0">
                使用デッキとこの相手の相性
              </span>
              <span className="text-[0.65625rem] font-bold text-success-600 rounded-full bg-success/15 px-2.5 py-1 whitespace-nowrap shrink-0">
                ✓ {savedLabel}
              </span>
            </div>
            <span className="text-[0.625rem] text-default-400 leading-snug">
              現在の対戦環境
              <br />「{matchup.environmentTitle}」での成績
            </span>
          </div>

          {/* 相手のデッキ */}
          <div className="flex flex-col gap-3.5 rounded-2xl bg-default-50 border border-default-100 p-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-0 shrink-0">
                {([1, 2] as const).map((slot) => (
                  <PokemonSprite
                    key={slot}
                    id={getDeckSpriteBySlot(opponentSprites, slot)?.id}
                    size={40}
                  />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[0.625rem] font-bold tracking-wide text-default-400">
                  対戦相手のデッキ
                </div>
                <div className="text-base font-bold leading-tight truncate mt-0.5">
                  {opponentName}
                </div>
              </div>
            </div>

            <div className="flex items-end gap-4">
              <div className="flex flex-col gap-1 shrink-0">
                <span className="text-[0.625rem] font-bold text-default-400">
                  使用デッキの勝率
                </span>
                <span className="text-[1.75rem] font-black tabular-nums leading-none">
                  {winRate != null ? `${(winRate * 100).toFixed(1)}%` : "—"}
                </span>
              </div>
              <div className="flex flex-col gap-1 pl-4 border-l border-default-200 min-w-0">
                <span className="text-[0.625rem] font-bold text-default-400">戦績</span>
                <span className="text-[1.0625rem] font-black tabular-nums leading-none whitespace-nowrap">
                  {wins}勝{losses}敗{draws > 0 && `${draws}分`}
                  <span className="ml-1 text-[0.6875rem] font-bold text-default-400">
                    （{count}戦）
                  </span>
                </span>
              </div>
            </div>

            {/* 勝ち・負け・引き分けの内訳の帯 */}
            <div
              className="flex h-[7px] gap-[1.5px] overflow-hidden rounded-full bg-default-100"
              aria-hidden
            >
              {wins > 0 && <span className="bg-success" style={{ flexGrow: wins, flexBasis: 0 }} />}
              {losses > 0 && (
                <span className="bg-danger" style={{ flexGrow: losses, flexBasis: 0 }} />
              )}
              {draws > 0 && (
                <span className="bg-default-300" style={{ flexGrow: draws, flexBasis: 0 }} />
              )}
            </div>
          </div>

          {/* 勝敗の意味づけ */}
          <div
            className={`flex items-center gap-3 rounded-2xl p-3.5 ${
              good ? "bg-success/12" : "bg-warning/12"
            }`}
          >
            <span
              className={`grid place-items-center w-9 h-9 rounded-xl text-xl shrink-0 ${
                good ? "bg-success/20" : "bg-warning/25"
              }`}
            >
              {verdictIcon}
            </span>
            <span
              className={`text-[0.84375rem] font-bold leading-snug whitespace-pre-line ${
                good ? "text-success-600" : "text-warning-700"
              }`}
            >
              {verdictMsg}
            </span>
          </div>

          {/* 次への一言 */}
          <p className="text-[0.71875rem] leading-relaxed text-default-500 text-center px-1">
            記録を続けるほど、この相手との
            <br />
            <span className="font-bold text-default-700">本当の相性</span>
            がはっきり見えてきます。
          </p>

          {/* CTA */}
          <div className="flex flex-col gap-2">
            <Button
              color="primary"
              radius="lg"
              className="font-bold h-12 shadow-md"
              startContent={<LuFilePen className="w-4 h-4" />}
              onPress={primaryCta.onPress}
            >
              {primaryCta.label}
            </Button>
            {secondaryCta && (
              <Button
                variant="light"
                radius="lg"
                className="font-bold text-default-500 h-10"
                onPress={secondaryCta.onPress}
              >
                {secondaryCta.label}
              </Button>
            )}
          </div>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
